package app.mikraal.groups.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Forbidden;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.NotificationAudiences;
import app.mikraal.groups.api.UpdatePeriods;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 08, second part: update periods. Which members a period touches is computed when asked (current memberships
 * in its sections), so a family that joins during the period is asked too. One answer per member and period, whoever
 * answers first; the answer of the health block "unchanged" needs the account to have opened the record during the
 * period (its {@code read} entry in the audit), and is kept as "not-filled" if there was nothing in it. Events carry
 * identifiers only; the activities module sends the reminders.
 */
final class UpdatePeriodsJdbc implements UpdatePeriods {

    private static final String GUARDIAN = "guardian";
    private static final String HOLDER = "holder";
    private static final int LISTED = 50;
    private static final int MAX_MEMBERS = 10;
    private static final int MAX_SECTIONS = 20;
    private static final int MAX_MESSAGE = 1000;

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final DocumentAccess access;
    private final Accounts accounts;
    private final Permissions permissions;
    private final Audit audit;
    private final FilledHealthRecords healthRecords;
    private final JsonMapper json;

    UpdatePeriodsJdbc(ModuleDb db, Outbox outbox, Reads reads, DocumentAccess access, Accounts accounts,
                      Permissions permissions, Audit audit, FilledHealthRecords healthRecords, JsonMapper json) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.access = access;
        this.accounts = accounts;
        this.permissions = permissions;
        this.audit = audit;
        this.healthRecords = healthRecords;
        this.json = json;
    }

    record Row(UUID id, List<UUID> sectionIds, LocalDate deadline, String message, UUID openerPersonId, Instant openedAt,
               Instant closedAt) {
    }

    record Answer(UUID memberId, UUID submissionId, Blocks blocks, UUID accountId, UUID personId, String capacity,
                  Instant confirmedAt) {
    }

    private static final String COLUMNS = """
            select id, section_ids, deadline, message, opener_person_id, opened_at, closed_at from update_period\s""";

    private static Row row(ResultSet rs, int n) throws SQLException {
        Timestamp closed = rs.getTimestamp(7);
        return new Row(rs.getObject(1, UUID.class), List.of((UUID[]) rs.getArray(2).getArray()),
                rs.getObject(3, LocalDate.class), rs.getString(4), rs.getObject(5, UUID.class),
                rs.getTimestamp(6).toInstant(), closed == null ? null : closed.toInstant());
    }

    private Answer answer(ResultSet rs, int n) throws SQLException {
        return new Answer(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), json.readValue(rs.getString(3), Blocks.class),
                rs.getObject(4, UUID.class), rs.getObject(5, UUID.class), rs.getString(6), rs.getTimestamp(7).toInstant());
    }

    private Optional<Row> find(UUID id, boolean lock) {
        return db.jdbc().sql(COLUMNS + "where id = ?" + (lock ? " for update" : "")).param(id).query(UpdatePeriodsJdbc::row).optional();
    }

    private boolean isOpen(Row p) {
        return p.closedAt() == null && !reads.today().isAfter(p.deadline());
    }

    /** Members with a current membership in the period's sections (every section if none), in name order. */
    private List<UUID> scope(Row p) {
        Timestamp now = reads.now();
        UUID[] sections = p.sectionIds().toArray(UUID[]::new);
        return db.jdbc().sql("""
                select p.id from person p
                where p.deleted_at is null and exists (
                  select 1 from membership pe where pe.person_id = p.id and pe.role = 'member'
                    and pe.valid_from <= ? and (pe.valid_to is null or pe.valid_to > ?)
                    and (cardinality(?::uuid[]) = 0 or pe.section_id = any(?::uuid[])))
                order by p.name, p.surnames, p.id""")
                .params(now, now, sections, sections).query(UUID.class).list();
    }

    private Map<UUID, Answer> answers(UUID period) {
        Map<UUID, Answer> r = new HashMap<>();
        db.jdbc().sql("""
                select member_id, submission_id, blocks::text, account_id, confirmer_person_id, capacity, confirmed_at
                from update_confirmation where period_id = ?""")
                .param(period).query(this::answer).list().forEach(a -> r.put(a.memberId(), a));
        return r;
    }

    // --- Family ---

    /** A member of the account in a period, gathered inside the group's transaction. */
    record Gathered(Row period, UUID memberId, boolean isMe, boolean canConfirm, boolean seesHealth, Answer answer) {
    }

    @Override
    public List<FamilyPeriod> myPeriods() {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        List<Row> open = toAnswer();
        if (open.isEmpty()) {
            return List.of();
        }
        List<Gathered> gathered = db.tx().inGroup(() -> gather(account, me, open));
        return gathered.isEmpty() ? List.of() : familyView(account, me, gathered);
    }

    /** The periods families can answer now. It opens its own transaction, or joins the current one. */
    List<Row> toAnswer() {
        return RequestMemo.of("groups.open-periods", () -> db.tx().readOnly(() -> db.jdbc()
                .sql(COLUMNS + "where closed_at is null and deadline >= ? order by opened_at desc, id")
                .param(reads.today()).query(UpdatePeriodsJdbc::row).list()));
    }

    /** The account's members in each period that it can see, with what it can do. */
    private List<Gathered> gather(UUID account, Set<UUID> me, List<Row> periods) {
        Map<UUID, Boolean> mine = new LinkedHashMap<>(); // member -> is the account's own record
        reads.holderRecord(account).filter(p -> access.can(account, Relations.HOLDER, p)).ifPresent(p -> mine.put(p, true));
        for (UUID person : me) {
            reads.membersOf(person).forEach(m -> mine.putIfAbsent(m, false));
        }
        List<Gathered> r = new ArrayList<>();
        Map<UUID, Boolean> seeing = new HashMap<>();
        Map<UUID, Boolean> delivering = new HashMap<>();
        Map<UUID, Boolean> health = new HashMap<>();
        for (Row p : periods) {
            Map<UUID, Answer> answers = answers(p.id());
            for (UUID m : scope(p)) {
                if (!mine.containsKey(m) || !seeing.computeIfAbsent(m, x -> access.canSee(account, x))) {
                    continue;
                }
                boolean sees = health.computeIfAbsent(m, x -> access.can(account, Relations.VIEW_HEALTH, x));
                boolean can = sees && delivering.computeIfAbsent(m, x -> access.can(account, Relations.CAN_SUBMIT_DOCUMENTS, x));
                r.add(new Gathered(p, m, mine.get(m), can, sees, answers.get(m)));
            }
        }
        return r;
    }

    /** Outside the group's transaction: the audit lives in its own module. */
    private List<FamilyPeriod> familyView(UUID account, Set<UUID> me, List<Gathered> gathered) {
        Map<String, Boolean> opened = new HashMap<>();
        for (Gathered g : gathered) {
            if (g.canConfirm() && g.answer() == null) {
                opened.put(key(g), audit.done(account, g.memberId(), HealthRecordsJdbc.AUDIT_DATA, HealthRecordsJdbc.READ,
                        g.period().openedAt()));
            }
        }
        return db.tx().inGroup(() -> {
            Map<UUID, Row> periods = new LinkedHashMap<>();
            Map<UUID, List<FamilyMember>> members = new HashMap<>();
            for (Gathered g : gathered) {
                periods.putIfAbsent(g.period().id(), g.period());
                Answer a = g.answer();
                members.computeIfAbsent(g.period().id(), x -> new ArrayList<>()).add(new FamilyMember(member(g.memberId()),
                        g.isMe(), g.canConfirm() && a == null && isOpen(g.period()), opened.getOrDefault(key(g), false),
                        a == null ? null : confirmation(a, me, g.seesHealth())));
            }
            return periods.values().stream().map(p -> new FamilyPeriod(p.id(), p.message(), p.deadline(), p.openedAt(),
                    members.get(p.id()))).toList();
        });
    }

    private static String key(Gathered g) {
        return g.period().id() + "/" + g.memberId();
    }

    @Override
    public FamilyPeriod confirm(UUID periodId, NewConfirmation n) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        validate(n);
        Row period = db.tx().inGroup(() -> find(periodId, false).orElseThrow(Reads::notFound));
        // The health record opened during the period, read before the group's transaction (the audit is its own module).
        Set<UUID> opened = new HashSet<>();
        for (MemberAnswer a : n.confirmations()) {
            if (UNCHANGED.equals(a.blocks().health())
                    && audit.done(account, a.memberId(), HealthRecordsJdbc.AUDIT_DATA, HealthRecordsJdbc.READ, period.openedAt())) {
                opened.add(a.memberId());
            }
        }
        List<Gathered> gathered = db.tx().inGroup(() -> {
            // Answers to the same period are served in turn: of two guardians at once, only the first counts.
            reads.block("update-confirmation/" + periodId);
            Row p = find(periodId, false).orElseThrow(Reads::notFound);
            List<UUID> retried = db.jdbc().sql("select account_id from update_confirmation where period_id = ? and submission_id = ?")
                    .params(periodId, n.id()).query(UUID.class).list();
            if (!retried.isEmpty()) {
                // A retry of the same request returns the same answers; an id already used by someone else is refused.
                if (retried.stream().anyMatch(x -> !x.equals(account))) {
                    throw new BusinessError("invalid-request", 400);
                }
                return gather(account, me, List.of(p));
            }
            if (db.jdbc().sql("select exists (select 1 from update_confirmation where submission_id = ?)").param(n.id())
                    .query(Boolean.class).single()) {
                throw new BusinessError("invalid-request", 400);
            }
            if (!isOpen(p)) {
                throw new BusinessError("update-period-closed", 409);
            }
            Set<UUID> inScope = new HashSet<>(scope(p));
            Map<UUID, Answer> answers = answers(periodId);
            Timestamp now = reads.now();
            for (MemberAnswer a : n.confirmations()) {
                UUID m = a.memberId();
                UUID person = access.requireFamily(account, me, m);
                if (!inScope.contains(m)) {
                    throw Reads.notFound();
                }
                access.requireSee(account, m);
                access.requireDeliver(account, m);
                if (!access.can(account, Relations.VIEW_HEALTH, m)) {
                    throw new BusinessError("missing-right", 403, Map.of("right", "view"));
                }
                if (answers.containsKey(m)) {
                    throw new BusinessError("update-already-confirmed", 409, Map.of("memberId", m.toString()));
                }
                if (UNCHANGED.equals(a.blocks().health()) && !opened.contains(m)) {
                    throw new BusinessError("health-record-not-opened", 409, Map.of("memberId", m.toString()));
                }
                db.jdbc().sql("""
                        insert into update_confirmation (tenant_id, period_id, member_id, submission_id, blocks, account_id,
                          confirmer_person_id, capacity, confirmed_at)
                        values (?, ?, ?, ?, ?::jsonb, ?, ?, ?, ?)""")
                        .params(CurrentContext.tenantRequired(), periodId, m, n.id(), json.writeValueAsString(asKept(m, a.blocks())),
                                account, person, person.equals(m) ? HOLDER : GUARDIAN, now)
                        .update();
                outbox.publish(Event.of("groups.data-confirmed.v1", Map.of("updatePeriodId", periodId.toString(),
                        "memberId", m.toString())));
            }
            return gather(account, me, List.of(p));
        });
        List<FamilyPeriod> r = familyView(account, me, gathered);
        if (r.isEmpty()) {
            throw Reads.notFound();
        }
        return r.get(0);
    }

    /** Leaving an empty health record as it was is not the same as saying that what is in it still holds. */
    private Blocks asKept(UUID memberId, Blocks b) {
        return UNCHANGED.equals(b.health()) && !healthRecords.has(memberId)
                ? new Blocks(b.data(), b.guardians(), b.documents(), NOT_FILLED) : b;
    }

    private static void validate(NewConfirmation n) {
        if (n == null || n.id() == null) {
            throw MemberDataRules.invalid(List.of("id"));
        }
        if (n.confirmations() == null || n.confirmations().isEmpty() || n.confirmations().size() > MAX_MEMBERS) {
            throw MemberDataRules.invalid(List.of("confirmations"));
        }
        Set<UUID> seen = new HashSet<>();
        for (MemberAnswer a : n.confirmations()) {
            if (a == null || a.memberId() == null || !seen.add(a.memberId())) {
                throw MemberDataRules.invalid(List.of("confirmations"));
            }
            Blocks b = a.blocks();
            List<String> wrong = new ArrayList<>();
            if (b == null) {
                wrong.addAll(BLOCKS);
            } else {
                check(b.data(), DATA, wrong);
                check(b.guardians(), GUARDIANS, wrong);
                check(b.documents(), DOCUMENTS, wrong);
                check(b.health(), HEALTH, wrong);
            }
            if (!wrong.isEmpty()) {
                throw MemberDataRules.invalid(wrong.stream().map(w -> "blocks." + w).toList());
            }
        }
    }

    private static void check(String answer, String block, List<String> wrong) {
        if (!UNCHANGED.equals(answer) && !CHANGED.equals(answer)) {
            wrong.add(block);
        }
    }

    // --- Kraal ---

    private UUID requireManage() {
        UUID account = DocumentAccess.account();
        permissions.require(account, Relations.MANAGE_UPDATE_PERIODS, FgaObject.group(CurrentContext.tenantRequired()));
        return account;
    }

    @Override
    public Period open(NewPeriod n) {
        UUID account = requireManage();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            if (n == null || n.id() == null) {
                throw MemberDataRules.invalid(List.of("id"));
            }
            reads.block("update-period/" + n.id());
            Optional<Row> existing = find(n.id(), false);
            if (existing.isPresent()) {
                return period(existing.get());
            }
            List<UUID> sections = n.sectionIds() == null ? List.of() : n.sectionIds();
            List<String> wrong = new ArrayList<>();
            LocalDate today = reads.today();
            if (n.deadline() == null || n.deadline().isBefore(today) || n.deadline().isAfter(today.plusYears(1))) {
                wrong.add("deadline");
            }
            if (n.message() == null || n.message().isBlank() || n.message().length() > MAX_MESSAGE) {
                wrong.add("message");
            }
            if (sections.size() > MAX_SECTIONS || sections.contains(null) || new HashSet<>(sections).size() != sections.size()
                    || db.jdbc().sql("select count(*) from section where id = any(?)").param(sections.toArray(UUID[]::new))
                            .query(Long.class).single() != sections.size()) {
                wrong.add("sectionIds");
            }
            if (!wrong.isEmpty()) {
                throw MemberDataRules.invalid(wrong);
            }
            int inserted = db.jdbc().sql("""
                    insert into update_period (id, tenant_id, section_ids, deadline, message, opened_by, opener_person_id, opened_at)
                    values (?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(n.id(), CurrentContext.tenantRequired(), sections.toArray(UUID[]::new), n.deadline(), n.message(),
                            account, me.stream().sorted().findFirst().orElse(null), reads.now())
                    .update();
            if (inserted == 0) {
                // The id exists in another group: it is not this one's to reuse.
                throw new BusinessError("invalid-request", 400);
            }
            outbox.publish(Event.of("groups.update-period-opened.v1", Map.of("updatePeriodId", n.id().toString(),
                    "sectionIds", sections.stream().map(UUID::toString).toList(), "deadline", n.deadline().toString())));
            return period(find(n.id(), false).orElseThrow());
        });
    }

    @Override
    public List<Period> periods() {
        requireManage();
        return db.tx().inGroup(() -> db.jdbc().sql(COLUMNS + "order by opened_at desc, id limit ?").param(LISTED)
                .query(UpdatePeriodsJdbc::row).list().stream().map(p -> period(p)).toList());
    }

    @Override
    public Period close(UUID periodId) {
        UUID account = requireManage();
        return db.tx().inGroup(() -> {
            Row p = find(periodId, true).orElseThrow(Reads::notFound);
            if (p.closedAt() == null) {
                db.jdbc().sql("update update_period set closed_at = ?, closed_by = ?, version = version + 1 where id = ?")
                        .params(reads.now(), account, periodId).update();
            }
            return period(find(periodId, false).orElseThrow());
        });
    }

    /** What the tracking and the reminders need, gathered inside the group's transaction. */
    record Situation(Row period, List<UUID> scope, Map<UUID, Answer> answers, Map<UUID, Set<UUID>> noticePeople,
                     Map<UUID, UUID> holders, Map<UUID, Instant> lastReminder, Set<UUID> remindedToday) {

        List<UUID> pending() {
            return scope.stream().filter(m -> !answers.containsKey(m)).toList();
        }
    }

    private Situation situation(Row p) {
        List<UUID> scope = scope(p);
        Map<UUID, Answer> answers = answers(p.id());
        Map<UUID, Set<UUID>> notice = new HashMap<>();
        Map<UUID, UUID> holders = new HashMap<>();
        for (UUID m : scope) {
            if (answers.containsKey(m)) {
                continue;
            }
            Set<UUID> people = new LinkedHashSet<>();
            reads.guardians(m).stream().filter(g -> g.rights().contains("notices")).forEach(g -> people.add(g.guardianId()));
            notice.put(m, people);
            reads.holderOf(m).ifPresent(a -> holders.put(m, a));
        }
        Map<UUID, Instant> last = new HashMap<>();
        Set<UUID> today = new HashSet<>();
        LocalDate day = reads.today();
        db.jdbc().sql("select account_id, day, sent_at from update_reminder where period_id = ?").param(p.id())
                .query((rs, n) -> {
                    UUID a = rs.getObject(1, UUID.class);
                    Instant at = rs.getTimestamp(3).toInstant();
                    last.merge(a, at, (x, y) -> x.isAfter(y) ? x : y);
                    if (day.equals(rs.getObject(2, LocalDate.class))) {
                        today.add(a);
                    }
                    return a;
                }).list();
        return new Situation(p, scope, answers, notice, holders, last, today);
    }

    /** The accounts a reminder for each pending member goes to: guardians with {@code notices} and the holder. */
    private Map<UUID, Set<UUID>> recipients(Situation s, List<UUID> members) {
        Set<UUID> people = new HashSet<>();
        members.forEach(m -> people.addAll(s.noticePeople().getOrDefault(m, Set.of())));
        Map<UUID, UUID> accountOf = accounts.accountsOfPeople(people);
        Map<UUID, Set<UUID>> r = new LinkedHashMap<>();
        for (UUID m : members) {
            Set<UUID> to = new LinkedHashSet<>();
            s.noticePeople().getOrDefault(m, Set.of()).stream().map(accountOf::get).filter(java.util.Objects::nonNull).forEach(to::add);
            Optional.ofNullable(s.holders().get(m)).ifPresent(to::add);
            r.put(m, to);
        }
        return r;
    }

    @Override
    public Tracking tracking(UUID periodId) {
        UUID account = requireManage();
        Set<UUID> me = access.myPeople();
        Situation s = db.tx().inGroup(() -> situation(find(periodId, false).orElseThrow(Reads::notFound)));
        Map<UUID, Set<UUID>> to = recipients(s, s.pending());
        Set<UUID> health = new HashSet<>(permissions.objectsWith(account, Relations.VIEW_HEALTH, "member"));
        Set<UUID> remindable = new HashSet<>();
        to.values().forEach(remindable::addAll);
        remindable.removeAll(s.remindedToday());
        return db.tx().inGroup(() -> {
            List<Responded> responded = new ArrayList<>();
            List<Pending> pending = new ArrayList<>();
            for (UUID m : s.scope()) {
                Answer a = s.answers().get(m);
                if (a != null) {
                    Confirmation c = confirmation(a, me, health.contains(m));
                    responded.add(new Responded(member(m), c));
                } else {
                    Instant last = to.getOrDefault(m, Set.of()).stream().map(s.lastReminder()::get)
                            .filter(java.util.Objects::nonNull).max(Instant::compareTo).orElse(null);
                    pending.add(new Pending(member(m), last));
                }
            }
            return new Tracking(period(s.period()), responded, pending, remindable.size());
        });
    }

    @Override
    public ReminderResult remind(UUID periodId, List<UUID> memberIds) {
        requireManage();
        if (memberIds != null && (memberIds.contains(null) || new HashSet<>(memberIds).size() != memberIds.size())) {
            throw MemberDataRules.invalid(List.of("memberIds"));
        }
        Situation s = db.tx().inGroup(() -> {
            Row p = find(periodId, false).orElseThrow(Reads::notFound);
            if (!isOpen(p)) {
                throw new BusinessError("update-period-closed", 409);
            }
            return situation(p);
        });
        List<UUID> members = s.pending();
        if (memberIds != null) {
            if (!new HashSet<>(s.scope()).containsAll(memberIds)) {
                throw MemberDataRules.invalid(List.of("memberIds"));
            }
            // Someone may have answered in between: only those still pending.
            members = members.stream().filter(memberIds::contains).toList();
        }
        Set<UUID> to = new LinkedHashSet<>();
        recipients(s, members).values().forEach(to::addAll);
        return db.tx().inGroup(() -> send(periodId, to));
    }

    /** Notes who is reminded today and asks for it, together. The activities module sends it (package 11). */
    private ReminderResult send(UUID periodId, Set<UUID> to) {
        LocalDate day = reads.today();
        Timestamp now = reads.now();
        List<UUID> sent = new ArrayList<>();
        // In a fixed order: two people reminding at once wait for each other instead of deadlocking.
        for (UUID a : to.stream().sorted().toList()) {
            int n = db.jdbc().sql("""
                    insert into update_reminder (tenant_id, period_id, account_id, day, sent_at) values (?, ?, ?, ?, ?)
                    on conflict do nothing""")
                    .params(CurrentContext.tenantRequired(), periodId, a, day, now).update();
            if (n == 1) {
                sent.add(a);
            }
        }
        if (!sent.isEmpty()) {
            outbox.publish(Event.of("groups.update-reminder-requested.v1", Map.of("updatePeriodId", periodId.toString(),
                    "day", day.toString(), "accountIds", sent.stream().map(UUID::toString).toList())));
        }
        return new ReminderResult(sent.size(), to.size() - sent.size());
    }

    /** Package 11: who has still to answer that period, by its deadline of now, inside the group's transaction. */
    Optional<NotificationAudiences.ToDo> toDo(UUID periodId, Collection<UUID> among) {
        return find(periodId, false).filter(this::isOpen).map(p -> {
            Set<UUID> answered = answers(periodId).keySet();
            return new NotificationAudiences.ToDo(p.deadline(), scope(p).stream()
                    .filter(m -> !answered.contains(m) && (among == null || among.contains(m)))
                    .collect(java.util.stream.Collectors.toSet()));
        }).filter(t -> !t.members().isEmpty());
    }

    /** Package 11: the reminders of the calendar, for the active group and inside its transaction. */
    int remindDue() {
        LocalDate today = reads.today();
        int n = 0;
        for (Row p : db.jdbc().sql(COLUMNS + "where closed_at is null and deadline >= ? order by id").param(today)
                .query(UpdatePeriodsJdbc::row).list()) {
            if (FamilyRemindersTask.remindToday(today, p.openedAt().atZone(reads.zone()).toLocalDate(), p.deadline())) {
                Situation s = situation(p);
                Set<UUID> to = new LinkedHashSet<>();
                recipients(s, s.pending()).values().forEach(to::addAll);
                n += send(p.id(), to).reminded();
            }
        }
        return n;
    }

    // --- Views ---

    private Period period(Row p) {
        List<Families.Section> sections = p.sectionIds().isEmpty() ? List.of() : db.jdbc().sql("""
                select id, name, type from section where id = any(?) order by min_age, name, id""")
                .param(p.sectionIds().toArray(UUID[]::new))
                .query((rs, n) -> new Families.Section(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3))).list();
        List<UUID> scope = scope(p);
        Set<UUID> answered = answers(p.id()).keySet();
        int responded = (int) scope.stream().filter(answered::contains).count();
        Person opener = p.openerPersonId() == null ? null
                : reads.person(p.openerPersonId()).map(x -> new Person(x.id(), x.name(), x.surnames(), false)).orElse(null);
        return new Period(p.id(), sections, p.deadline(), p.message(), p.openedAt(), opener, isOpen(p), p.closedAt(),
                responded, scope.size() - responded);
    }

    private Confirmation confirmation(Answer a, Set<UUID> me, boolean withHealth) {
        Person by = reads.person(a.personId()).map(x -> new Person(x.id(), x.name(), x.surnames(), me.contains(x.id())))
                .orElse(new Person(a.personId(), "", "", me.contains(a.personId())));
        Blocks b = a.blocks();
        return new Confirmation(withHealth ? b : new Blocks(b.data(), b.guardians(), b.documents(), null), a.confirmedAt(), by,
                a.capacity());
    }

    private Member member(UUID id) {
        Reads.Person p = reads.personOrError(id);
        return new Member(id, p.name(), p.surnames(), reads.section(id).orElse(null));
    }
}
