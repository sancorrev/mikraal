package app.mikraal.groups.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.groups.api.Renewals;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.language.Language;
import app.mikraal.platform.language.TextCatalog;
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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Package 10, third part: the reminder of the renewal. A generic email to the guardians with the {@code notices} right
 * and to the holder, at most one a day per account and round (the row in {@code renewal_reminder} decides, so two
 * people pressing at once send one).
 */
final class RenewalReminders {

    private static final Logger LOG = LoggerFactory.getLogger(RenewalReminders.class);
    private static final String CATALOG = "renewal-reminder";

    private final ModuleDb db;
    private final Reads reads;
    private final Accounts accounts;
    private final EmailChannel email;
    private final TextCatalog texts;

    RenewalReminders(ModuleDb db, Reads reads, Accounts accounts, EmailChannel email, TextCatalog texts) {
        this.db = db;
        this.reads = reads;
        this.accounts = accounts;
        this.email = email;
        this.texts = texts;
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
        UUID[] ids = members.toArray(UUID[]::new);
        Timestamp now = reads.now();
        Map<UUID, Set<UUID>> people = new HashMap<>();
        db.jdbc().sql("""
                select t.member_id, t.guardian_id from guardianship t
                join guardian_rights d on d.guardianship_id = t.id and d.valid_to is null and 'notices' = any(d.rights)
                where t.member_id = any(?) and t.valid_from <= ? and (t.valid_to is null or t.valid_to > ?)""")
                .params(ids, now, now)
                .query((rs, n) -> people.computeIfAbsent(rs.getObject(1, UUID.class), x -> new LinkedHashSet<>())
                        .add(rs.getObject(2, UUID.class))).list();
        Set<UUID> guardians = new HashSet<>();
        people.values().forEach(guardians::addAll);
        Map<UUID, UUID> accountOf = accounts.accountsOfPeople(guardians);
        Map<UUID, Set<UUID>> r = new HashMap<>();
        people.forEach((member, of) -> of.stream().map(accountOf::get).filter(java.util.Objects::nonNull)
                .forEach(a -> r.computeIfAbsent(member, x -> new LinkedHashSet<>()).add(a)));
        db.jdbc().sql("""
                select person_id, account_id from holdership
                where person_id = any(?) and valid_from <= ? and (valid_to is null or valid_to > ?)""")
                .params(ids, now, now)
                .query((rs, n) -> r.computeIfAbsent(rs.getObject(1, UUID.class), x -> new LinkedHashSet<>())
                        .add(rs.getObject(2, UUID.class))).list();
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

    Renewals.ReminderResult send(UUID round, Audience to) {
        Map<UUID, String> emails = accounts.emailsOf(to.all());
        List<UUID> sent = new ArrayList<>();
        int[] already = {0};
        String group = db.tx().inGroup(() -> {
            LocalDate day = reads.today();
            Timestamp now = reads.now();
            // In a fixed order: two people reminding at once wait for each other instead of deadlocking.
            for (UUID a : emails.keySet().stream().sorted().toList()) {
                int n = db.jdbc().sql("""
                        insert into renewal_reminder (tenant_id, round_id, account_id, day, sent_at) values (?, ?, ?, ?, ?)
                        on conflict do nothing""")
                        .params(CurrentContext.tenantRequired(), round, a, day, now).update();
                if (n == 1) {
                    sent.add(a);
                } else {
                    already[0]++;
                }
            }
            return db.jdbc().sql("select name from scout_group where id = nullif(current_setting('app.tenant_id', true), '')::uuid")
                    .query(String.class).single();
        });
        // After the commit: a failed email does not undo the record, and the log never names the recipient.
        for (UUID a : sent) {
            Language language = accounts.languageOf(a).flatMap(Language::fromLabel).orElse(Language.ES_ES);
            try {
                email.send(new EmailChannel.Email(emails.get(a), texts.text(CATALOG, "subject", language),
                        texts.text(CATALOG, "body", language, group)));
            } catch (RuntimeException e) {
                LOG.error("ALERT could not send an email: {}", e.getClass().getSimpleName());
            }
        }
        return new Renewals.ReminderResult(sent.size(), already[0]);
    }
}
