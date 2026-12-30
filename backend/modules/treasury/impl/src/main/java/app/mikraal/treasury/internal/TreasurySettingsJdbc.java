package app.mikraal.treasury.internal;

import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.treasury.api.TreasurySettings;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Package 13. The group's account and its sibling discount. Changing the account is how somebody would keep the families'
 * money, so it asks to sign in again, tells the whole coordination and is audited.
 */
class TreasurySettingsJdbc implements TreasurySettings {

    /** What the person has to change it since they signed in. */
    static final Duration RECENT = Duration.ofMinutes(10);
    private static final int MAX_HOLDER = 70;
    private static final int MAX_PERCENT = 90;
    private static final String AUDITED = "treasury.group-account";

    /** @param replaced whether there was another one before */
    record Current(Account account, boolean replaced) {
    }

    private final ModuleDb db;
    private final TreasuryAccess access;
    private final Outbox outbox;
    private final Audit audit;
    private final Clock clock;

    TreasurySettingsJdbc(ModuleDb db, TreasuryAccess access, Outbox outbox, Audit audit, Clock clock) {
        this.db = db;
        this.access = access;
        this.outbox = outbox;
        this.audit = audit;
        this.clock = clock;
    }

    @Override
    public Settings view() {
        access.manage();
        return db.tx().readOnly(this::settings);
    }

    private Settings settings() {
        return new Settings(current().map(Current::account).orElse(null), discount());
    }

    /** Inside a transaction, like the next one. */
    Optional<Current> current() {
        return db.jdbc().sql("""
                select a.id, a.holder, a.iban, a.valid_from, exists (select 1 from group_account b where b.valid_to is not null)
                from group_account a where a.valid_to is null""")
                .query((rs, n) -> new Current(new Account(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getTimestamp(4).toInstant()), rs.getBoolean(5))).optional();
    }

    /** Without it nobody would know where to transfer. */
    Account required() {
        return current().map(Current::account).orElseThrow(() -> new BusinessError("group-account-missing", 409));
    }

    SiblingDiscount discount() {
        return db.jdbc().sql("select two_percent, three_or_more_percent from sibling_discount where valid_to is null")
                .query((rs, n) -> new SiblingDiscount(rs.getInt(1), rs.getInt(2))).optional().orElse(new SiblingDiscount(0, 0));
    }

    @Override
    public Settings changeAccount(UUID id, String holder, String iban) {
        UUID account = access.manage();
        String name = holder == null ? "" : holder.strip();
        Optional<String> number = Iban.parse(iban);
        if (id == null || name.isEmpty() || name.length() > MAX_HOLDER) {
            throw TreasuryAccess.invalid(id == null ? "id" : "holder");
        }
        if (number.isEmpty()) {
            throw TreasuryAccess.invalid("iban");
        }
        Optional<Settings> done = db.tx().inGroup(() -> known(id, name, number.get()) ? Optional.of(settings()) : Optional.empty());
        if (done.isPresent()) {
            return done.get();
        }
        requireRecentSignIn();
        Settings r = db.tx().inGroup(() -> {
            Instant now = clock.instant();
            db.jdbc().sql("select pg_advisory_xact_lock(hashtextextended('treasury.group-account:' || ?::text, 0))")
                    .param(CurrentContext.tenantRequired()).query((rs, n) -> n).list();
            db.jdbc().sql("update group_account set valid_to = ? where valid_to is null").param(Timestamp.from(now)).update();
            int created = db.jdbc().sql("""
                    insert into group_account (id, tenant_id, holder, iban, created_by_account_id, valid_from) values (?, ?, ?, ?, ?, ?)
                    on conflict (id) do nothing""")
                    .params(id, CurrentContext.tenantRequired(), name, number.get(), account, Timestamp.from(now)).update();
            if (created == 0) {
                throw conflict();
            }
            outbox.publish(Event.of("treasury.group-account-changed.v1", Map.of("groupAccountId", id.toString())));
            return settings();
        });
        audit.register(AUDITED, "update", null, null);
        return r;
    }

    private boolean known(UUID id, String holder, String iban) {
        return db.jdbc().sql("select holder = ? and iban = ? from group_account where id = ?").params(holder, iban, id)
                .query(Boolean.class).optional().map(same -> {
                    if (!same) {
                        throw conflict();
                    }
                    return true;
                }).orElse(false);
    }

    private static BusinessError conflict() {
        return new BusinessError("conflict", 409);
    }

    private void requireRecentSignIn() {
        Instant at = CurrentContext.get().map(Context::signedInAt).orElse(null);
        if (at == null || at.isBefore(clock.instant().minus(RECENT))) {
            throw new BusinessError("sign-in-again-required", 403, Map.of("maxAgeSeconds", RECENT.toSeconds()));
        }
    }

    @Override
    public Settings changeSiblingDiscount(int two, int threeOrMore) {
        UUID account = access.manage();
        if (two < 0 || two > MAX_PERCENT) {
            throw TreasuryAccess.invalid("twoPercent");
        }
        if (threeOrMore < two || threeOrMore > MAX_PERCENT) {
            throw TreasuryAccess.invalid("threeOrMorePercent");
        }
        return db.tx().inGroup(() -> {
            db.jdbc().sql("select pg_advisory_xact_lock(hashtextextended('treasury.sibling-discount:' || ?::text, 0))")
                    .param(CurrentContext.tenantRequired()).query((rs, n) -> n).list();
            if (!discount().equals(new SiblingDiscount(two, threeOrMore))) {
                Timestamp now = Timestamp.from(clock.instant());
                db.jdbc().sql("update sibling_discount set valid_to = ? where valid_to is null").param(now).update();
                db.jdbc().sql("""
                        insert into sibling_discount (id, tenant_id, two_percent, three_or_more_percent, created_by_account_id, valid_from)
                        values (?, ?, ?, ?, ?, ?)""")
                        .params(Ids.newId(), CurrentContext.tenantRequired(), two, threeOrMore, account, now).update();
            }
            return settings();
        });
    }
}
