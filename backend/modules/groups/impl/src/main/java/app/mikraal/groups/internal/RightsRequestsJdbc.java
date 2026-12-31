package app.mikraal.groups.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.RightsRequests;
import app.mikraal.groups.api.Rounds;
import app.mikraal.groups.api.Withdrawals;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.navigation.Entry;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.platform.personaldata.PersonalDataEraser;
import app.mikraal.platform.personaldata.Retention;
import app.mikraal.platform.personaldata.WithdrawalEffect;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;

/** {@link RightsRequests} on {@code groups.rights_request}; the deletion, step by step, on {@code groups.erasure_step}. */
final class RightsRequestsJdbc implements RightsRequests {

    static final Entry INBOX = new Entry(Set.of(Relations.MANAGE_FAMILIES), Set.of());
    private static final Logger LOG = LoggerFactory.getLogger(RightsRequestsJdbc.class);
    private static final int PAGE = 50;
    private static final int MAX_REASON = 1000;

    record Settings(int answerWithinMonths, int warnDaysBefore, Duration erasureGrace, int copyAvailableHours, boolean draft) {
    }

    record Row(UUID id, UUID member, String kind, String status, UUID account, UUID submitter, Instant submittedAt, LocalDate answerBy,
               Instant resolvedAt, UUID resolver, String reason, LocalDate lastDay, Instant eraseFrom, Set<UUID> others, Instant completedAt) {
    }

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final DocumentAccess access;
    private final Permissions permissions;
    private final Families families;
    private final WithdrawalsJdbc withdrawals;
    private final GroupSource groups;
    private final ObjectProvider<PersonalDataEraser> erasers;
    private final ObjectProvider<WithdrawalEffect> effects;
    private final BlockedIdentities identities;
    private final Audit audit;
    private final Retention retention;
    private final Settings settings;

    RightsRequestsJdbc(ModuleDb db, Outbox outbox, Reads reads, DocumentAccess access, Permissions permissions, Families families,
                       WithdrawalsJdbc withdrawals, GroupSource groups, ObjectProvider<PersonalDataEraser> erasers,
                       ObjectProvider<WithdrawalEffect> effects, BlockedIdentities identities, Audit audit, Retention retention, Settings settings) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.access = access;
        this.permissions = permissions;
        this.families = families;
        this.withdrawals = withdrawals;
        this.groups = groups;
        this.erasers = erasers;
        this.effects = effects;
        this.identities = identities;
        this.audit = audit;
        this.retention = retention;
        this.settings = settings;
    }

    // --- Family ---

    @Override
    public Privacy privacy() {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        List<Families.Managed> people = families.managedPeople();
        List<PrivacyPerson> all = db.tx().readOnly(() -> people.stream().map(p -> {
            boolean can = canAsk(account, p.id());
            Optional<WithdrawalsJdbc.Current> current = withdrawals.current(p.id());
            LocalDate last = db.jdbc().sql("select last_day from withdrawal where member_id = ? order by registered_at desc limit 1").param(p.id())
                    .query(LocalDate.class).optional().filter(d -> current.isEmpty() || withdrawals.handled(current.get().id())).orElse(null);
            return new PrivacyPerson(new Person(p.id(), p.name(), p.surnames(), p.isMe()), current.isPresent(), last, can,
                    can ? List.of() : whoCan(p.id()), open(p.id()).map(Row::id).orElse(null));
        }).toList());
        return new Privacy(settings.answerWithinMonths(), settings.copyAvailableHours(), settings.draft(), retention.all(), all);
    }

    /** Whoever could sign for them, or themselves. */
    private boolean canAsk(UUID account, UUID member) {
        return access.can(account, Relations.HOLDER, member) || access.can(account, Relations.CAN_SIGN, member);
    }

    private List<String> whoCan(UUID member) {
        if (reads.holderOf(member).isPresent()) {
            return reads.person(member).map(p -> List.of(p.name())).orElse(List.of());
        }
        return reads.guardians(member).stream().filter(g -> g.rights().contains("sign")).map(Reads.CurrentGuardian::name).toList();
    }

    private Optional<Row> open(UUID member) {
        return db.jdbc().sql(ROWS + "where member_id = ? and status in ('submitted', 'accepted')").param(member)
                .query(RightsRequestsJdbc::row).optional();
    }

    @Override
    public List<FamilyRequest> mine() {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        List<Families.Managed> people = families.managedPeople();
        return db.tx().readOnly(() -> db.jdbc().sql(ROWS + "where member_id = any(?) order by submitted_at desc, id desc")
                .param(people.stream().map(Families.Managed::id).toArray(UUID[]::new)).query(RightsRequestsJdbc::row).list().stream()
                .map(r -> family(r, account, people)).toList());
    }

    @Override
    public FamilyRequest send(UUID id, UUID memberId, String kind) {
        UUID account = DocumentAccess.account();
        UUID tenant = CurrentContext.tenantRequired();
        List<String> wrong = new ArrayList<>();
        if (id == null) {
            wrong.add("id");
        }
        if (memberId == null) {
            wrong.add("memberId");
        }
        if (!WITHDRAWAL.equals(kind) && !ERASURE.equals(kind)) {
            wrong.add("kind");
        }
        if (!wrong.isEmpty()) {
            throw MemberDataRules.invalid(wrong);
        }
        Set<UUID> me = access.myPeople();
        List<Families.Managed> people = families.managedPeople();
        return db.tx().inGroup(() -> {
            UUID person = access.requireFamily(account, me, memberId);
            requireAsk(account, memberId);
            reads.block("groups.rights-request:" + memberId);
            Optional<Row> same = find(id);
            if (same.isPresent()) {
                if (!same.get().member().equals(memberId) || !same.get().kind().equals(kind) || !same.get().account().equals(account)) {
                    throw new BusinessError("conflict", 409);
                }
                return family(same.get(), account, people);
            }
            open(memberId).ifPresent(o -> {
                throw new BusinessError("rights-request-open", 409, Map.of("rightsRequestId", o.id().toString()));
            });
            if (WITHDRAWAL.equals(kind) && withdrawals.current(memberId).filter(c -> !withdrawals.handled(c.id())).isEmpty()) {
                throw new BusinessError("member-withdrawn", 409, Map.of("memberId", memberId.toString()));
            }
            int inserted = db.jdbc().sql("""
                    insert into rights_request (id, tenant_id, member_id, kind, status, account_id, submitter_person_id, capacity, submitted_at, answer_by)
                    values (?, ?, ?, ?, 'submitted', ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(id, tenant, memberId, kind, account, person, person.equals(memberId) ? "holder" : "guardian", reads.now(),
                            reads.today().plusMonths(settings.answerWithinMonths())).update();
            if (inserted == 0) {
                throw new BusinessError("conflict", 409);
            }
            outbox.publish(Event.of("groups.rights-request-submitted.v1",
                    Map.of("rightsRequestId", id.toString(), "memberId", memberId.toString(), "kind", kind)));
            return family(find(id).orElseThrow(), account, people);
        });
    }

    private void requireAsk(UUID account, UUID member) {
        if (!canAsk(account, member)) {
            throw new BusinessError("missing-right", 403, Map.of("right", "sign"));
        }
    }

    @Override
    public FamilyRequest cancel(UUID id) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        List<Families.Managed> people = families.managedPeople();
        return db.tx().inGroup(() -> {
            Row r = lock(id);
            UUID person = access.requireFamily(account, me, r.member());
            requireAsk(account, r.member());
            if (!CANCELLED.equals(r.status())) {
                resolve(r, CANCELLED, account, person, null, null);
            }
            return family(find(id).orElseThrow(), account, people);
        });
    }

    private FamilyRequest family(Row r, UUID account, List<Families.Managed> people) {
        Person member = people.stream().filter(p -> p.id().equals(r.member())).findFirst()
                .map(p -> new Person(p.id(), p.name(), p.surnames(), p.isMe())).orElseThrow(Reads::notFound);
        boolean mine = r.account().equals(account);
        return new FamilyRequest(r.id(), r.kind(), r.status(), member, r.submittedAt(), mine,
                mine ? null : reads.person(r.submitter()).map(Reads.Person::name).orElse(null), r.answerBy(), r.resolvedAt(), r.lastDay(),
                r.reason(), SUBMITTED.equals(r.status()) && canAsk(account, r.member()));
    }

    // --- Kraal ---

    private UUID requireKraal() {
        UUID account = DocumentAccess.account();
        permissions.require(account, Relations.MANAGE_FAMILIES, FgaObject.group(CurrentContext.tenantRequired()));
        return account;
    }

    @Override
    public Page list(String status, UUID before) {
        requireKraal();
        if (status != null && !status.equals("open") && !status.equals("closed")) {
            throw MemberDataRules.invalid(List.of("status"));
        }
        return db.tx().readOnly(() -> {
            LocalDate today = reads.today();
            List<Row> rows = new ArrayList<>();
            if (!"closed".equals(status) && before == null) {
                rows.addAll(db.jdbc().sql(ROWS + "where status = 'submitted' order by answer_by, submitted_at, id").query(RightsRequestsJdbc::row).list());
            }
            boolean more = false;
            if (!"open".equals(status)) {
                Row from = before == null ? null : find(before).orElseThrow(Reads::notFound);
                Timestamp at = from == null || from.resolvedAt() == null ? null : Timestamp.from(from.resolvedAt());
                List<Row> closed = db.jdbc().sql(ROWS + """
                        where status <> 'submitted' and (cast(? as timestamptz) is null or (resolved_at, id) < (cast(? as timestamptz), cast(? as uuid)))
                        order by resolved_at desc, id desc limit ?""").params(at, at, before, PAGE + 1).query(RightsRequestsJdbc::row).list();
                more = closed.size() > PAGE;
                rows.addAll(more ? closed.subList(0, PAGE) : closed);
            }
            return new Page(rows.stream().map(r -> kraal(r, today)).toList(), more);
        });
    }

    @Override
    public Detail detail(UUID id) {
        requireKraal();
        return db.tx().readOnly(() -> view(find(id).orElseThrow(Reads::notFound)));
    }

    @Override
    public Detail accept(UUID id, LocalDate lastDay) {
        UUID account = requireKraal();
        Set<UUID> me = access.myPeople();
        Row r = db.tx().inGroup(() -> lock(id));
        if (ACCEPTED.equals(r.status()) || COMPLETED.equals(r.status())) {
            return detail(id);
        }
        RightsRequestStateMachine.check(r.status(), ACCEPTED);
        // First the withdrawal, which is idempotent: if this stops here, accepting again finds it handled.
        LocalDate last = db.tx().inGroup(() -> withdrawals.current(r.member())).map(c -> {
            Optional<LocalDate> handled = db.tx().inGroup(() -> withdrawals.lastDayOf(c.id()));
            if (handled.isPresent()) {
                return handled.get();
            }
            if (lastDay == null) {
                throw MemberDataRules.invalid(List.of("lastDay"));
            }
            return withdrawals.withdraw(r.member(), new Withdrawals.NewWithdrawal(id, lastDay)).lastDay();
        }).orElseGet(() -> db.tx().inGroup(() -> withdrawals.lastDay(r.member())).orElse(null));
        db.tx().inGroup(() -> {
            Row again = lock(id);
            if (SUBMITTED.equals(again.status())) {
                resolve(again, ACCEPTED, account, me.stream().sorted().findFirst().orElse(null), null, last);
            } else if (!ACCEPTED.equals(again.status())) {
                RightsRequestStateMachine.check(again.status(), ACCEPTED);
            }
        });
        return detail(id);
    }

    @Override
    public Detail reject(UUID id, String reason) {
        UUID account = requireKraal();
        Set<UUID> me = access.myPeople();
        String why = reason == null ? "" : reason.strip();
        if (why.isEmpty() || why.length() > MAX_REASON) {
            throw MemberDataRules.invalid(List.of("reason"));
        }
        return db.tx().inGroup(() -> {
            Row r = lock(id);
            if (!(REJECTED.equals(r.status()) && why.equals(r.reason()))) {
                resolve(r, REJECTED, account, me.stream().sorted().findFirst().orElse(null), why, null);
            }
            return view(find(id).orElseThrow());
        });
    }

    private void resolve(Row r, String to, UUID account, UUID person, String reason, LocalDate lastDay) {
        RightsRequestStateMachine.check(r.status(), to);
        db.jdbc().sql("update rights_request set status = ?, resolved_at = ?, resolved_by = ?, resolver_person_id = ?, reason = ?, last_day = ? where id = ?")
                .params(to, reads.now(), account, person, reason, lastDay, r.id()).update();
        outbox.publish(Event.of("groups.rights-request-resolved.v1",
                Map.of("rightsRequestId", r.id().toString(), "memberId", r.member().toString(), "kind", r.kind(), "status", to)));
    }

    private Request kraal(Row r, LocalDate today) {
        return new Request(r.id(), r.kind(), r.status(), person(r.member()), sectionOf(r.member()), r.submittedAt(), person(r.submitter()), r.answerBy(),
                SUBMITTED.equals(r.status()) && r.answerBy().isBefore(today), r.resolvedAt());
    }

    private Families.Section sectionOf(UUID member) {
        return reads.person(member).isEmpty() ? null : reads.section(member).orElse(null);
    }

    private Rounds.Person person(UUID id) {
        return id == null ? null : reads.person(id).map(p -> new Rounds.Person(p.id(), p.name(), p.surnames())).orElse(null);
    }

    private Detail view(Row r) {
        List<Step> history = new ArrayList<>();
        history.add(new Step(SUBMITTED, r.submittedAt(), person(r.submitter())));
        if (r.resolvedAt() != null) {
            history.add(new Step(COMPLETED.equals(r.status()) ? ACCEPTED : r.status(), r.resolvedAt(), person(r.resolver())));
        }
        if (r.completedAt() != null) {
            history.add(new Step(COMPLETED, r.completedAt(), null));
        }
        List<Guardian> guardians = reads.person(r.member()).isEmpty() ? List.of() : reads.guardians(r.member()).stream()
                .map(g -> new Guardian(new Rounds.Person(g.guardianId(), g.name(), g.surnames()), g.relationship(), g.guardianId().equals(r.submitter()))).toList();
        return new Detail(kraal(r, reads.today()), withdrawals.current(r.member()).isPresent(), r.lastDay(), r.reason(), guardians, history);
    }

    @Override
    public WithdrawalSummary withdrawalSummary(UUID memberId, LocalDate lastDay) {
        requireKraal();
        record Base(Families.Section section, LocalDate last, LocalDate first, LocalDate latest, LocalDate roundEnd, boolean handled, int requests, int access) {
        }
        Base b = db.tx().readOnly(() -> {
            reads.personOrError(memberId);
            Optional<WithdrawalsJdbc.Current> c = withdrawals.current(memberId);
            LocalDate today = reads.today();
            int open = db.jdbc().sql("""
                    select (select count(*) from change_request where member_id = :m and status = 'submitted')
                         + (select count(*) from health_change_request where member_id = :m and status = 'submitted')
                         + (select count(*) from member_data_change_request where member_id = :m and status = 'submitted')""")
                    .param("m", memberId).query(Integer.class).single();
            int people = c.isEmpty() ? 0 : db.jdbc().sql("""
                    select count(distinct person_id) from position where section_id = ? and valid_from <= ? and (valid_to is null or valid_to > ?)""")
                    .params(c.get().sectionId(), reads.now(), reads.now()).query(Integer.class).single();
            Optional<LocalDate> handled = c.isEmpty() ? withdrawals.lastDay(memberId) : withdrawals.lastDayOf(c.get().id());
            LocalDate last = handled.orElse(lastDay == null ? today : lastDay);
            LocalDate end = c.map(WithdrawalsJdbc.Current::roundEnd).orElse(null);
            return new Base(reads.section(memberId).orElse(null), last, c.map(x -> LocalDate.ofInstant(x.from().toInstant(), reads.zone())).orElse(null),
                    end == null ? null : end.isAfter(today) ? end : today, end, c.isEmpty() || handled.isPresent(), open, people);
        });
        Map<String, Integer> counts = new java.util.HashMap<>();
        effects.orderedStream().forEach(e -> counts.put(e.key(), e.count(memberId, b.last())));
        return new WithdrawalSummary(memberId, b.section(), b.last(), b.first(), b.latest(), b.handled(),
                new Closes(counts.getOrDefault(WithdrawalEffect.PAYMENTS, 0), counts.getOrDefault(WithdrawalEffect.SIGNUPS, 0), b.requests(), b.access()),
                retention.all().stream().map(r -> new Kept(r.category(), r.until(b.last(), b.roundEnd()), r.erase())).toList(), settings.draft());
    }

    // --- By itself ---

    @Override
    public Review review() {
        int told = 0;
        int completed = 0;
        int failed = 0;
        for (UUID tenant : groups.groupIds()) {
            Context system = Context.system(tenant);
            try {
                told += CurrentContext.with(system, () -> db.tx().inGroupNew(this::tellDue));
                CurrentContext.with(system, () -> db.tx().inGroupNew(identities::purge));
                for (UUID id : CurrentContext.with(system, () -> db.tx().inGroupNew(this::toComplete))) {
                    try {
                        completed += CurrentContext.with(system, () -> complete(id)) ? 1 : 0;
                    } catch (RuntimeException e) {
                        failed++;
                        LOG.error("ALERT a request about data stopped halfway, it will go on: request={} reason={}", id, e.getClass().getSimpleName());
                    }
                }
            } catch (RuntimeException e) {
                failed++;
                LOG.error("ALERT could not go through the requests about data of a group: group={} reason={}", tenant, e.getClass().getSimpleName());
            }
        }
        return new Review(told, completed, failed);
    }

    private int tellDue() {
        List<Row> due = db.jdbc().sql(ROWS + "where status = 'submitted' and due_told_at is null and answer_by <= ? for update skip locked")
                .param(reads.today().plusDays(settings.warnDaysBefore())).query(RightsRequestsJdbc::row).list();
        for (Row r : due) {
            db.jdbc().sql("update rights_request set due_told_at = ? where id = ?").params(reads.now(), r.id()).update();
            outbox.publish(Event.of("groups.rights-request-due.v1",
                    Map.of("rightsRequestId", r.id().toString(), "answerBy", r.answerBy().toString())));
        }
        return due.size();
    }

    /** Accepted, out of the group and, for an erasure, with its day of grace over. Whoever came back is not touched. */
    private List<UUID> toComplete() {
        Instant now = reads.now().toInstant();
        List<UUID> r = new ArrayList<>();
        for (Row a : db.jdbc().sql(ROWS + "where status = 'accepted' order by resolved_at, id").query(RightsRequestsJdbc::row).list()) {
            if (withdrawals.current(a.member()).isPresent() || withdrawals.waiting(a.member())) {
                continue;
            }
            if (WITHDRAWAL.equals(a.kind())) {
                r.add(a.id());
                continue;
            }
            Instant from = a.eraseFrom();
            if (from == null) {
                Instant out = a.lastDay() == null ? a.resolvedAt() : a.lastDay().plusDays(1).atStartOfDay(reads.zone()).toInstant();
                from = (out.isAfter(a.resolvedAt()) ? out : a.resolvedAt()).plus(settings.erasureGrace());
                db.jdbc().sql("update rights_request set erase_from = ? where id = ?").params(Timestamp.from(from), a.id()).update();
            }
            if (!from.isAfter(now)) {
                r.add(a.id());
            }
        }
        return r;
    }

    private boolean complete(UUID id) {
        Row r = db.tx().inGroup(() -> find(id)).orElseThrow();
        if (ERASURE.equals(r.kind())) {
            Set<UUID> others = r.others() != null ? r.others() : db.tx().inGroupNew(() -> {
                Set<UUID> found = identities.onlyBecauseOf(r.member());
                db.jdbc().sql("update rights_request set others = ? where id = ?").params(found.toArray(UUID[]::new), id).update();
                // Before anything goes: who they were, for what has to be kept.
                identities.block(r.member(), found, r.lastDay());
                return found;
            });
            List<PersonalDataEraser> all = erasers.orderedStream().sorted(java.util.Comparator.comparing(PersonalDataEraser::last)
                    .thenComparing(PersonalDataEraser::module)).toList();
            for (PersonalDataEraser e : all) {
                if (!stepDone(id, e.module())) {
                    e.eraseMember(r.member(), others);
                    db.tx().inGroupNew(() -> db.jdbc()
                            .sql("insert into erasure_step (tenant_id, request_id, module, done_at) values (?, ?, ?, ?) on conflict do nothing")
                            .params(CurrentContext.tenantRequired(), id, e.module(), reads.now()).update());
                }
            }
        }
        if (ERASURE.equals(r.kind())) {
            audit.register("member", "erase", r.member(), null);
        }
        return db.tx().inGroupNew(() -> {
            Row again = lock(id);
            if (!ACCEPTED.equals(again.status())) {
                return false;
            }
            RightsRequestStateMachine.check(again.status(), COMPLETED);
            db.jdbc().sql("update rights_request set status = 'completed', completed_at = ? where id = ?").params(reads.now(), id).update();
            if (ERASURE.equals(r.kind())) {
                outbox.publish(Event.of("groups.member-erased.v1", Map.of("memberId", r.member().toString(), "rightsRequestId", id.toString())));
            }
            return true;
        });
    }

    private boolean stepDone(UUID id, String module) {
        return db.tx().inGroupNew(() -> db.jdbc().sql("select exists (select 1 from erasure_step where request_id = ? and module = ?)")
                .params(id, module).query(Boolean.class).single());
    }

    // --- Rows ---

    private static final String ROWS = """
            select id, member_id, kind, status, account_id, submitter_person_id, submitted_at, answer_by, resolved_at, resolver_person_id, reason,
              last_day, erase_from, others, completed_at from rights_request
            """;

    private Optional<Row> find(UUID id) {
        return db.jdbc().sql(ROWS + "where id = ?").param(id).query(RightsRequestsJdbc::row).optional();
    }

    private Row lock(UUID id) {
        return db.jdbc().sql(ROWS + "where id = ? for update").param(id).query(RightsRequestsJdbc::row).optional().orElseThrow(Reads::notFound);
    }

    private static Row row(ResultSet rs, int n) throws SQLException {
        return new Row(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4), rs.getObject(5, UUID.class),
                rs.getObject(6, UUID.class), rs.getTimestamp(7).toInstant(), rs.getObject(8, LocalDate.class), instant(rs.getTimestamp(9)),
                rs.getObject(10, UUID.class), rs.getString(11), rs.getObject(12, LocalDate.class), instant(rs.getTimestamp(13)),
                rs.getArray(14) == null ? null : Set.of((UUID[]) rs.getArray(14).getArray()), instant(rs.getTimestamp(15)));
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
