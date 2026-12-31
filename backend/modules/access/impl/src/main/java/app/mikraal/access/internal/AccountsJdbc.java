package app.mikraal.access.internal;

import app.mikraal.access.api.SignupPending;
import app.mikraal.access.api.Terms;
import app.mikraal.access.api.TermsOutdated;
import app.mikraal.access.api.EmailNotVerified;
import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.AdulthoodNotConfirmed;
import app.mikraal.access.api.IdentityProvider;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.language.Language;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Accounts in {@code access.account} (identifiers only, no RLS) and {@code access.account_data} (RLS by
 * {@code app.account_id}: only the account itself sees it).
 */
class AccountsJdbc implements Accounts {

    private static final Logger LOG = LoggerFactory.getLogger(AccountsJdbc.class);
    private static final String COLUMNS = """
            account_id, email, name, surnames, phone, language, terms_version, terms_accepted_at, version""";

    private final ModuleDb db;
    private final Outbox outbox;
    private final Terms terms;
    private final IdentityProvider provider;
    private final WebSessionStore webSessions;
    private final Clock clock;

    AccountsJdbc(ModuleDb db, Outbox outbox, Terms terms, IdentityProvider provider, WebSessionStore webSessions, Clock clock) {
        this.db = db;
        this.outbox = outbox;
        this.terms = terms;
        this.provider = provider;
        this.webSessions = webSessions;
        this.clock = clock;
    }

    @Override
    public SignupResult completeRegistration(String idpSubject, Registration registration) {
        return db.tx().withoutGroup(() -> {
            Optional<UUID> existing = subjectId(idpSubject);
            if (existing.isPresent()) {
                setAccount(existing.get());
                Optional<View> data = read(existing.get());
                if (data.isPresent()) {
                    return new SignupResult(data.get(), false);
                }
            }
            // A token of an account just deleted is still valid for some minutes: it does not bring it back.
            if (db.jdbc().sql("select exists (select 1 from account_deletion where subject_sha256 = ?)")
                    .param(AccountDeletionJdbc.sha256(idpSubject)).query(Boolean.class).single()) {
                throw new BusinessError("unauthenticated", 401);
            }
            validate(registration);
            Timestamp now = Timestamp.from(clock.instant());
            db.jdbc().sql("insert into account (id, idp_subject, created_at) values (?, ?, ?) on conflict do nothing")
                    .params(registration.id(), idpSubject, now).update();
            // If the id already belonged to another account, the subject still has no account: the client must generate another id.
            UUID id = subjectId(idpSubject).orElseThrow(() -> new BusinessError("conflict", 409));
            setAccount(id);
            String language = registration.language() == null ? Language.current().label()
                    : Language.fromLabel(registration.language()).orElseThrow(() -> new BusinessError("invalid-request", 400)).label();
            int inserted = db.jdbc().sql("""
                    insert into account_data (account_id, email, email_verified_at, language, adult_at,
                                              terms_version, terms_accepted_at, updated_at)
                    values (?, ?, ?, ?, ?, ?, ?, ?) on conflict do nothing""")
                    .params(id, registration.email().trim().toLowerCase(Locale.ROOT), now, language, now,
                            registration.termsVersion(), now, now)
                    .update();
            if (inserted == 1) {
                outbox.publishFromAccount(Event.of("access.account-created.v1", Map.of("accountId", id.toString())), id);
            }
            return new SignupResult(read(id).orElseThrow(), inserted == 1);
        });
    }

    private void validate(Registration registration) {
        if (!registration.emailVerified() || registration.email() == null || registration.email().isBlank()) {
            throw new EmailNotVerified();
        }
        if (!registration.adult()) {
            throw new AdulthoodNotConfirmed();
        }
        String current = terms.current().version();
        if (!current.equals(registration.termsVersion())) {
            throw new TermsOutdated(current);
        }
    }

    /** Inside the signup transaction: the account has just come from the validated token, never from the request. */
    private void setAccount(UUID id) {
        db.jdbc().sql("select set_config('app.account_id', ?, true)").param(id.toString()).query(String.class).single();
    }

    private Optional<UUID> subjectId(String idpSubject) {
        return db.jdbc().sql("select id from account where idp_subject = ? and deleted_at is null")
                .param(idpSubject).query(UUID.class).optional();
    }

    private Optional<View> read(UUID id) {
        return db.jdbc().sql("select " + COLUMNS + " from account_data where account_id = ?")
                .param(id).query(AccountsJdbc::view).optional();
    }

    private static View view(ResultSet rs, int n) throws SQLException {
        return new View(rs.getObject("account_id", UUID.class), rs.getString("email"), rs.getString("name"),
                rs.getString("surnames"), rs.getString("phone"), rs.getString("language"),
                rs.getString("terms_version"), rs.getTimestamp("terms_accepted_at").toInstant(),
                rs.getLong("version"));
    }

    private static UUID myAccount() {
        return CurrentContext.accountId().orElseThrow(SignupPending::new);
    }

    @Override
    public View me() {
        UUID account = myAccount();
        return db.tx().withoutGroup(() -> read(account)).orElseThrow(SignupPending::new);
    }

    @Override
    public View changeMyData(DataChange change) {
        UUID account = myAccount();
        String language = change.language() == null ? null
                : Language.fromLabel(change.language()).orElseThrow(() -> new BusinessError("invalid-request", 400)).label();
        return db.tx().withoutGroup(() -> {
            int n = db.jdbc().sql("""
                    update account_data set name = coalesce(?, name), surnames = coalesce(?, surnames),
                           phone = coalesce(?, phone), language = coalesce(?, language),
                           version = version + 1, updated_at = ?
                    where account_id = ?""")
                    .params(clean(change.name()), clean(change.surnames()), clean(change.phone()), language,
                            Timestamp.from(clock.instant()), account)
                    .update();
            if (n == 0) {
                throw new SignupPending();
            }
            return read(account).orElseThrow();
        });
    }

    private static String clean(String s) {
        return s == null ? null : s.strip();
    }

    @Override
    public List<Link> myLinks() {
        UUID account = myAccount();
        return RequestMemo.of("access.my-links", () -> db.tx().withoutGroup(() -> db.jdbc().sql("""
                select tenant_id, person_id from account_person
                where account_id = ? and valid_from <= ? and (valid_to is null or valid_to > ?) order by tenant_id, person_id""")
                .params(account, Timestamp.from(clock.instant()), Timestamp.from(clock.instant()))
                .query((rs, n) -> new Link(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class))).list()));
    }

    @Override
    public boolean hasLink(UUID tenantId, UUID personId) {
        Optional<UUID> account = CurrentContext.accountId();
        if (account.isEmpty()) {
            return false;
        }
        Timestamp now = Timestamp.from(clock.instant());
        // No group set: the per-account policy shows only the account's own links.
        return CurrentContext.with(Context.ofAccount(account.get(), null), () -> db.tx().withoutGroupNew(() -> db.jdbc().sql("""
                select exists (select 1 from account_person where account_id = ? and tenant_id = ? and person_id = ?
                               and valid_from <= ? and (valid_to is null or valid_to > ?))""")
                .params(account.get(), tenantId, personId, now, now).query(Boolean.class).single()));
    }

    @Override
    public void closeAllMySessions() {
        UUID account = myAccount();
        String subject = db.tx().withoutGroup(() -> {
            db.jdbc().sql("update session set closed_at = ? where account_id = ? and closed_at is null")
                    .params(Timestamp.from(clock.instant()), account).update();
            // The phones stop receiving push too (package 11).
            outbox.publishFromAccount(Event.of("access.sessions-closed.v1", Map.of("accountId", account.toString())), account);
            String idpSubject = db.jdbc().sql("select idp_subject from account where id = ?").param(account).query(String.class).single();
            webSessions.deleteAllOf(idpSubject);
            return idpSubject;
        });
        try {
            provider.closeSessions(subject);
        } catch (RuntimeException e) {
            // The backend sessions are already closed; repeating the operation is safe.
            LOG.error("ALERT could not close the sessions at the identity provider: {}", e.getClass().getSimpleName());
            throw new BusinessError("unavailable", 503);
        }
    }

    @Override
    public Optional<String> languageOf(UUID accountId) {
        return CurrentContext.with(Context.ofAccount(accountId, null), () -> db.tx().withoutGroupNew(() -> db.jdbc()
                .sql("select language from account_data where account_id = ?").param(accountId).query(String.class).optional()));
    }

    @Override
    public java.util.Map<UUID, UUID> accountsOfPeople(java.util.Collection<UUID> people) {
        java.util.Map<UUID, UUID> r = new java.util.HashMap<>();
        if (people.isEmpty()) {
            return r;
        }
        Timestamp now = Timestamp.from(clock.instant());
        db.tx().inGroup(() -> db.jdbc().sql("""
                select person_id, account_id from account_person
                where tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid and person_id = any(?)
                  and valid_from <= ? and (valid_to is null or valid_to > ?)""")
                .params(people.toArray(UUID[]::new), now, now)
                .query((rs, n) -> r.put(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class))).list());
        return r;
    }

    @Override
    public java.util.Map<UUID, String> emailsOf(java.util.Collection<UUID> accounts) {
        java.util.Map<UUID, String> r = new java.util.HashMap<>();
        if (accounts.isEmpty()) {
            return r;
        }
        Timestamp now = Timestamp.from(clock.instant());
        List<UUID> linked = db.tx().inGroup(() -> db.jdbc().sql("""
                select distinct account_id from account_person
                where tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid and account_id = any(?)
                  and valid_from <= ? and (valid_to is null or valid_to > ?)""")
                .params(accounts.toArray(UUID[]::new), now, now).query(UUID.class).list());
        // Contact details are protected per account: each one is read as that account, outside any group.
        for (UUID account : linked) {
            CurrentContext.with(Context.ofAccount(account, null), () -> db.tx().withoutGroupNew(() -> db.jdbc()
                    .sql("select email from account_data where account_id = ?").param(account).query(String.class).optional()))
                    .ifPresent(e -> r.put(account, e));
        }
        return r;
    }
}
