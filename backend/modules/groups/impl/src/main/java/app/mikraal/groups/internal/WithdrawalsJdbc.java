package app.mikraal.groups.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Rounds;
import app.mikraal.groups.api.Withdrawals;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Package 10, third part: a member's withdrawal. It ends the current membership after the last day and leaves every
 * row in place. The permissions of the section and the group over the member are closed when the last day has passed
 * ({@code groups.person-withdrawn.v1}): at once if it already had, otherwise by {@link RoundTurnoverTask}, so that
 * whoever leaves at the end of the round still has their health record at hand in the summer camp.
 */
final class WithdrawalsJdbc implements Withdrawals {

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final DocumentAccess access;
    private final Permissions permissions;
    private final ApplyNow apply;

    WithdrawalsJdbc(ModuleDb db, Outbox outbox, Reads reads, DocumentAccess access, Permissions permissions, ApplyNow apply) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.access = access;
        this.permissions = permissions;
        this.apply = apply;
    }

    record Row(UUID id, UUID memberId, LocalDate lastDay, Timestamp effectiveAt, UUID registrarPersonId, Timestamp registeredAt,
               Families.Section section) {
    }

    private static Row row(ResultSet rs, int n) throws SQLException {
        return new Row(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, LocalDate.class),
                rs.getTimestamp(4), rs.getObject(5, UUID.class), rs.getTimestamp(6),
                new Families.Section(rs.getObject(7, UUID.class), rs.getString(8), rs.getString(9)));
    }

    private Optional<Row> find(UUID id) {
        return db.jdbc().sql("""
                select w.id, w.member_id, w.last_day, w.effective_at, w.registrar_person_id, w.registered_at, s.id, s.name, s.type
                from withdrawal w join membership m on m.id = w.membership_id join section s on s.id = m.section_id
                where w.id = ?""").param(id).query(WithdrawalsJdbc::row).optional();
    }

    record Current(UUID id, UUID sectionId, UUID roundId, Timestamp from, LocalDate roundEnd) {
    }

    Optional<Current> current(UUID member) {
        Timestamp now = reads.now();
        return db.jdbc().sql("""
                select m.id, m.section_id, m.round_id, m.valid_from, r.valid_to
                from membership m join round r on r.id = m.round_id
                where m.person_id = ? and m.role = 'member' and m.valid_from <= ? and (m.valid_to is null or m.valid_to > ?)
                order by m.valid_from desc limit 1""")
                .params(member, now, now)
                .query((rs, n) -> new Current(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                        rs.getObject(3, UUID.class), rs.getTimestamp(4), rs.getObject(5, LocalDate.class))).optional();
    }

    @Override
    public Withdrawal withdraw(UUID memberId, NewWithdrawal w) {
        UUID account = DocumentAccess.account();
        UUID tenant = CurrentContext.tenantRequired();
        permissions.require(account, Relations.MANAGE_FAMILIES, FgaObject.group(tenant));
        List<String> wrong = new ArrayList<>();
        if (w == null || w.id() == null) {
            wrong.add("id");
        }
        if (w == null || w.lastDay() == null) {
            wrong.add("lastDay");
        }
        if (!wrong.isEmpty()) {
            throw MemberDataRules.invalid(wrong);
        }
        Set<UUID> me = access.myPeople();
        UUID event = db.tx().inGroup(() -> {
            // Neither the round turns over nor the family saves or completes the renewal meanwhile.
            reads.blockShared(RoundsJdbc.lockKey());
            reads.block(RenewalsJdbc.lockKey(memberId));
            reads.block(w.id());
            Optional<Row> same = find(w.id());
            if (same.isPresent()) {
                if (!same.get().memberId().equals(memberId) || !same.get().lastDay().equals(w.lastDay())) {
                    throw MemberDataRules.invalid(List.of("id"));
                }
                return pendingEvent(memberId);
            }
            reads.personOrError(memberId);
            Optional<Current> found = current(memberId);
            boolean already = db.jdbc().sql("select exists (select 1 from withdrawal where member_id = ? and "
                            + "(cast(? as uuid) is null or membership_id = ?))")
                    .params(memberId, found.map(Current::id).orElse(null), found.map(Current::id).orElse(null))
                    .query(Boolean.class).single();
            if (already) {
                throw new BusinessError("member-withdrawn", 409, Map.of("memberId", memberId.toString()));
            }
            Current c = found.orElseThrow(Reads::notFound);
            ZoneId zone = reads.zone();
            LocalDate today = reads.today();
            LocalDate first = LocalDate.ofInstant(c.from().toInstant(), zone);
            LocalDate last = c.roundEnd().isAfter(today) ? c.roundEnd() : today;
            if (w.lastDay().isBefore(first) || w.lastDay().isAfter(last)) {
                throw MemberDataRules.invalid(List.of("lastDay"));
            }
            Timestamp end = Timestamp.from(w.lastDay().plusDays(1).atStartOfDay(zone).toInstant());
            Timestamp now = reads.now();
            int inserted = db.jdbc().sql("""
                    insert into withdrawal (id, tenant_id, member_id, membership_id, last_day, effective_at, registered_by,
                      registrar_person_id, registered_at)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(w.id(), tenant, memberId, c.id(), w.lastDay(), end, account,
                            me.stream().sorted().findFirst().orElse(null), now).update();
            if (inserted == 0) {
                // The id exists in another group: it is not this one's to reuse.
                throw MemberDataRules.invalid(List.of("id"));
            }
            // The current membership, and the one of the new round if they had renewed: that one never starts.
            db.jdbc().sql("""
                    update membership set valid_to = greatest(cast(? as timestamptz), valid_from)
                    where person_id = ? and role = 'member' and (valid_to is null or valid_to > ?)""")
                    .params(end, memberId, end).update();
            db.jdbc().sql("update person set version = version + 1, updated_at = ? where id = ?").params(now, memberId).update();
            return end.after(now) ? null : applyOne(w.id());
        });
        if (event != null) {
            // The kraal's access closes before answering, as when a right is withdrawn (package 03).
            apply.to(() -> db.tx().inGroup(() -> delivered(event)));
        }
        return db.tx().inGroup(() -> view(find(w.id()).orElseThrow()));
    }

    // --- For the requests about data (package 14), inside a transaction ---

    /** Whether leaving that membership is already handled, even if the last day has not come. */
    boolean handled(UUID membership) {
        return lastDayOf(membership).isPresent();
    }

    Optional<LocalDate> lastDayOf(UUID membership) {
        return db.jdbc().sql("select last_day from withdrawal where membership_id = ?").param(membership).query(LocalDate.class).optional();
    }

    /** The last day of whoever is not in the group any more: with a withdrawal or because their round ended. */
    Optional<LocalDate> lastDay(UUID member) {
        Optional<LocalDate> handled = db.jdbc().sql("select last_day from withdrawal where member_id = ? order by registered_at desc limit 1")
                .param(member).query(LocalDate.class).optional();
        return handled.isPresent() ? handled : db.jdbc()
                .sql("select max(valid_to) from membership where person_id = ? and role = 'member' and valid_to is not null").param(member)
                .query((rs, n) -> Optional.ofNullable(rs.getTimestamp(1))).single()
                .map(t -> LocalDate.ofInstant(t.toInstant().minusMillis(1), reads.zone()));
    }

    /** Out of the group, but the rest of the modules have not been told yet, or have not finished with it. */
    boolean waiting(UUID member) {
        return db.jdbc().sql("select exists (select 1 from withdrawal where member_id = ? and applied_at is null)").param(member)
                .query(Boolean.class).single() || pendingEvent(member) != null;
    }

    private boolean delivered(UUID event) {
        return db.jdbc().sql("select delivered_at is not null from outbox where id = ?").param(event).query(Boolean.class).single();
    }

    /** On a retry: the event of the withdrawal, if it is still to be delivered. */
    private UUID pendingEvent(UUID member) {
        return db.jdbc().sql("""
                select id from outbox where type = 'groups.person-withdrawn.v1' and delivered_at is null and failed_at is null
                  and envelope->'data'->>'memberId' = ? limit 1""")
                .param(member.toString()).query(UUID.class).optional().orElse(null);
    }

    /** Inside the group's transaction: the withdrawals whose last day has passed take effect. Returns how many. */
    int applyDue() {
        List<UUID> due = db.jdbc().sql("""
                select id from withdrawal where applied_at is null and effective_at <= ? order by effective_at, id
                for update skip locked""").param(reads.now()).query(UUID.class).list();
        due.forEach(this::applyOne);
        return due.size();
    }

    private UUID applyOne(UUID id) {
        db.jdbc().sql("update withdrawal set applied_at = ? where id = ?").params(reads.now(), id).update();
        return db.jdbc().sql("""
                select w.member_id, m.section_id, m.round_id, w.last_day
                from withdrawal w join membership m on m.id = w.membership_id where w.id = ?""").param(id)
                .query((rs, n) -> outbox.publish(Event.of("groups.person-withdrawn.v1", Map.of(
                        "memberId", rs.getString(1), "sectionId", rs.getString(2), "roundId", rs.getString(3),
                        "lastDay", rs.getObject(4, LocalDate.class).toString())))).single();
    }

    private Withdrawal view(Row r) {
        Rounds.Person by = r.registrarPersonId() == null ? null : reads.person(r.registrarPersonId())
                .map(p -> new Rounds.Person(p.id(), p.name(), p.surnames())).orElse(null);
        return new Withdrawal(r.id(), r.memberId(), r.lastDay(), !r.effectiveAt().after(reads.now()), r.section(),
                r.registeredAt().toInstant(), by);
    }
}
