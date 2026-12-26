package app.mikraal.groups.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.groups.api.Renewals;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Package 10, third part: the reminder of the renewal. For the guardians with the {@code notices} right and
 * the holder, at most one a day per account and round (the row in {@code renewal_reminder} decides, so two
 * people pressing at once send one).
 */
final class RenewalReminders {

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final Accounts accounts;

    RenewalReminders(ModuleDb db, Outbox outbox, Reads reads, Accounts accounts) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.accounts = accounts;
    }

    /** The accounts to remind for each member, and when each one got the last reminder of this round. */
    record Audience(Map<UUID, Set<UUID>> accountsOf, Map<UUID, Instant> last, Set<UUID> remindedToday) {

        Set<UUID> all() {
            Set<UUID> r = new LinkedHashSet<>();
            accountsOf.values().forEach(r::addAll);
            return r;
        }

        Set<UUID> remindable() {
            Set<UUID> r = all();
            r.removeAll(remindedToday);
            return r;
        }

        /** Null for a member who is not to be reminded or whose accounts never were. */
        Instant lastReminder(UUID member) {
            return accountsOf.getOrDefault(member, Set.of()).stream().map(last::get).filter(java.util.Objects::nonNull)
                    .max(Instant::compareTo).orElse(null);
        }
    }

    /** Inside the group's transaction. */
    Audience audience(UUID round, Collection<UUID> members) {
        Map<UUID, Set<UUID>> r = NoticeAudiencesJdbc.accountsOf(db, reads, accounts, members);
        Map<UUID, Instant> last = new HashMap<>();
        Set<UUID> today = new HashSet<>();
        LocalDate day = reads.today();
        db.jdbc().sql("select account_id, max(day), max(sent_at) from renewal_reminder where round_id = ? group by account_id")
                .param(round).query((rs, n) -> {
                    UUID a = rs.getObject(1, UUID.class);
                    last.put(a, rs.getTimestamp(3).toInstant());
                    return !day.equals(rs.getObject(2, LocalDate.class)) || today.add(a);
                }).list();
        return new Audience(r, last, today);
    }

    /** Notes who is reminded today and asks for it, together. The activities module sends it (package 11). */
    Renewals.ReminderResult send(UUID round, Audience to) {
        return db.tx().inGroup(() -> {
            LocalDate day = reads.today();
            Timestamp now = reads.now();
            List<UUID> sent = new ArrayList<>();
            // In a fixed order: two people reminding at once wait for each other instead of deadlocking.
            List<UUID> all = to.all().stream().sorted().toList();
            for (UUID a : all) {
                int n = db.jdbc().sql("""
                        insert into renewal_reminder (tenant_id, round_id, account_id, day, sent_at) values (?, ?, ?, ?, ?)
                        on conflict do nothing""")
                        .params(CurrentContext.tenantRequired(), round, a, day, now).update();
                if (n == 1) {
                    sent.add(a);
                }
            }
            if (!sent.isEmpty()) {
                outbox.publish(Event.of("groups.renewal-reminder-requested.v1", Map.of("roundId", round.toString(),
                        "day", day.toString(), "accountIds", sent.stream().map(UUID::toString).toList())));
            }
            return new Renewals.ReminderResult(sent.size(), all.size() - sent.size());
        });
    }
}
