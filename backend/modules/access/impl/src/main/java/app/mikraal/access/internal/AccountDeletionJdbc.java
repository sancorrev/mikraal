package app.mikraal.access.internal;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import app.mikraal.access.api.AccountDeletion;
import app.mikraal.access.api.IdentityProvider;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.SignupPending;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.RecentSignIn;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.platform.personaldata.PersonalDataEraser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;

/**
 * {@link AccountDeletion}. The first transaction closes the account for good; the rest are steps noted in
 * {@code access.account_deletion_step}, each one repeatable, that go on from where they stopped.
 */
final class AccountDeletionJdbc implements AccountDeletion {

    private static final Logger LOG = LoggerFactory.getLogger(AccountDeletionJdbc.class);
    private static final Duration LEASE = Duration.ofMinutes(5);
    private static final int MAX_WAIT_MINUTES = 60;
    private static final int ALERT_FROM = 3;

    private final ModuleDb db;
    private final Outbox outbox;
    private final IdentityProvider provider;
    private final WebSessionStore webSessions;
    private final Permissions permissions;
    private final ObjectProvider<PersonalDataEraser> erasers;
    private final Clock clock;

    AccountDeletionJdbc(ModuleDb db, Outbox outbox, IdentityProvider provider, WebSessionStore webSessions, Permissions permissions,
                        ObjectProvider<PersonalDataEraser> erasers, Clock clock) {
        this.db = db;
        this.outbox = outbox;
        this.provider = provider;
        this.webSessions = webSessions;
        this.permissions = permissions;
        this.erasers = erasers;
        this.clock = clock;
    }

    @Override
    public void deleteMine() {
        UUID account = CurrentContext.accountId().orElseThrow(SignupPending::new);
        RecentSignIn.require(clock);
        CurrentContext.with(Context.ofAccount(account, null), () -> close(account));
        attempt(account);
    }

    /** From here on nobody signs in with it, whatever happens with the rest. */
    private void close(UUID account) {
        Map<UUID, Set<UUID>> groups = new HashMap<>();
        all().forEach(e -> e.groupsOf(account).forEach(g -> groups.put(g, Set.of())));
        db.tx().withoutGroup(() -> {
            String subject = db.jdbc().sql("select idp_subject from account where id = ? and deleted_at is null for update").param(account)
                    .query(String.class).optional().orElseThrow(SignupPending::new);
            Timestamp now = Timestamp.from(clock.instant());
            record Link(UUID tenant, UUID person) {
            }
            db.jdbc().sql("delete from account_person where account_id = ? returning tenant_id, person_id").param(account)
                    .query((rs, n) -> new Link(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class))).list()
                    .forEach(l -> groups.merge(l.tenant(), Set.of(l.person()), AccountDeletionJdbc::union));
            db.jdbc().sql("insert into account_deletion (account_id, provider_subject, subject_sha256, requested_at, next_attempt_at) values (?, ?, ?, ?, ?)")
                    .params(account, subject, sha256(subject), now, Timestamp.from(clock.instant().plus(LEASE))).update();
            groups.forEach((g, people) -> db.jdbc().sql("insert into account_deletion_group (account_id, group_id, person_ids) values (?, ?, ?)")
                    .params(account, g, people.toArray(UUID[]::new)).update());
            db.jdbc().sql("update account set deleted_at = ?, idp_subject = ? where id = ?").params(now, "deleted:" + account, account).update();
            db.jdbc().sql("update session set closed_at = ? where account_id = ? and closed_at is null").params(now, account).update();
            webSessions.deleteAllOf(subject);
            outbox.publishFromAccount(Event.of("access.sessions-closed.v1", Map.of("accountId", account.toString())), account);
            return null;
        });
    }

    @Override
    public int resume() {
        int n = 0;
        Optional<UUID> next;
        while ((next = take()).isPresent()) {
            n += attempt(next.get()) ? 1 : 0;
        }
        return n;
    }

    private Optional<UUID> take() {
        Instant now = clock.instant();
        return db.tx().withoutGroupNew(() -> db.jdbc().sql("""
                update account_deletion set next_attempt_at = ? where account_id = (
                  select account_id from account_deletion where finished_at is null and next_attempt_at <= ?
                  order by next_attempt_at limit 1 for update skip locked) returning account_id""")
                .params(Timestamp.from(now.plus(LEASE)), Timestamp.from(now)).query(UUID.class).optional());
    }

    private boolean attempt(UUID account) {
        try {
            run(account);
            return true;
        } catch (RuntimeException e) {
            int attempts = db.tx().withoutGroupNew(() -> db.jdbc()
                    .sql("update account_deletion set attempts = attempts + 1 where account_id = ? returning attempts").param(account)
                    .query(Integer.class).single());
            Instant again = clock.instant().plus(Duration.ofMinutes(Math.min(MAX_WAIT_MINUTES, 1L << Math.min(attempts, 6))));
            db.tx().withoutGroupNew(() -> db.jdbc().sql("update account_deletion set next_attempt_at = ? where account_id = ?")
                    .params(Timestamp.from(again), account).update());
            LOG.error("{}the deletion of an account stopped halfway, it will go on: account={} attempt={} reason={}",
                    attempts >= ALERT_FROM ? "ALERT " : "", account, attempts, e.getClass().getSimpleName());
            return false;
        }
    }

    private void run(UUID account) {
        step(account, "provider", () -> {
            Optional<String> subject = db.tx().withoutGroupNew(() -> db.jdbc()
                    .sql("select provider_subject from account_deletion where account_id = ? and provider_subject is not null").param(account)
                    .query(String.class).optional());
            subject.ifPresent(provider::deleteUser);
            db.tx().withoutGroupNew(() -> db.jdbc().sql("update account_deletion set provider_subject = null where account_id = ?").param(account).update());
        });
        step(account, "permissions", () -> permissions.forgetAccount(account));
        record InGroup(UUID group, Set<UUID> people) {
        }
        List<InGroup> groups = db.tx().withoutGroupNew(() -> db.jdbc()
                .sql("select group_id, person_ids from account_deletion_group where account_id = ? order by group_id").param(account)
                .query((rs, n) -> new InGroup(rs.getObject(1, UUID.class), Set.of((UUID[]) rs.getArray(2).getArray()))).list());
        for (InGroup g : groups) {
            for (PersonalDataEraser e : all()) {
                step(account, e.module() + "/" + g.group(),
                        () -> CurrentContext.with(Context.system(g.group()), () -> e.eraseAccountInGroup(account, g.people())));
            }
        }
        for (PersonalDataEraser e : all()) {
            step(account, e.module(), () -> CurrentContext.with(Context.ofAccount(account, null), () -> e.eraseAccount(account)));
        }
        CurrentContext.with(Context.ofAccount(account, null), () -> db.tx().withoutGroupNew(() -> {
            db.jdbc().sql("delete from session_web_group where account_id = ?").param(account).update();
            db.jdbc().sql("delete from session where account_id = ?").param(account).update();
            db.jdbc().sql("delete from account_data where account_id = ?").param(account).update();
            int n = db.jdbc().sql("update account_deletion set finished_at = ? where account_id = ? and finished_at is null")
                    .params(Timestamp.from(clock.instant()), account).update();
            if (n == 1) {
                outbox.publishFromAccount(Event.of("access.account-deleted.v1", Map.of("accountId", account.toString())), account);
            }
            return null;
        }));
    }

    private void step(UUID account, String step, Runnable action) {
        boolean done = db.tx().withoutGroupNew(() -> db.jdbc().sql("select exists (select 1 from account_deletion_step where account_id = ? and step = ?)")
                .params(account, step).query(Boolean.class).single());
        if (!done) {
            action.run();
            db.tx().withoutGroupNew(() -> db.jdbc().sql("insert into account_deletion_step (account_id, step, done_at) values (?, ?, ?) on conflict do nothing")
                    .params(account, step, Timestamp.from(clock.instant())).update());
        }
    }

    private List<PersonalDataEraser> all() {
        return erasers.stream().sorted(Comparator.comparing(PersonalDataEraser::module)).toList();
    }

    private static Set<UUID> union(Set<UUID> a, Set<UUID> b) {
        Set<UUID> r = new java.util.HashSet<>(a);
        r.addAll(b);
        return r;
    }

    static byte[] sha256(String subject) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(subject.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
