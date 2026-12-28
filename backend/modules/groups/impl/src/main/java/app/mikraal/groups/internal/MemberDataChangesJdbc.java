package app.mikraal.groups.internal;

import app.mikraal.access.api.Forbidden;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.MemberDataChanges;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 08. A member's data change by request: the family (or the adult holder) sends the fields that change with
 * the value it had in front; the secretary or the group coordination decides each field. The state machine is the one
 * of package 05 ({@link ChangeRequestStateMachine}). Events carry the names of the fields, never their values.
 */
final class MemberDataChangesJdbc implements MemberDataChanges {

    private static final String GUARDIAN = "guardian";
    private static final String HOLDER = "holder";
    private static final int RESOLVED_SHOWN = 10;

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final DocumentAccess access;
    private final Permissions permissions;
    private final JsonMapper json;

    MemberDataChangesJdbc(ModuleDb db, Outbox outbox, Reads reads, DocumentAccess access, Permissions permissions, JsonMapper json) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.access = access;
        this.permissions = permissions;
        this.json = json;
    }

    record Row(UUID id, UUID memberId, String status, List<String> fields, MemberData before, MemberData proposed,
               List<Decision> decisions, MemberData atResolution, UUID accountId, UUID submitterPersonId, String capacity,
               Instant submittedAt, Instant resolvedAt, UUID resolverPersonId) {
    }

    private static final String COLUMNS = """
            select id, member_id, status, fields, before::text, proposed::text, decisions::text, current_at_resolution::text,
                   account_id, submitter_person_id, capacity, submitted_at, resolved_at, resolver_person_id
            from member_data_change_request\s""";

    private Row row(ResultSet rs, int n) throws SQLException {
        return new Row(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3),
                List.of((String[]) rs.getArray(4).getArray()), data(rs.getString(5)), data(rs.getString(6)),
                rs.getString(7) == null ? List.of() : json.readValue(rs.getString(7), new TypeReference<List<Decision>>() { }),
                data(rs.getString(8)), rs.getObject(9, UUID.class), rs.getObject(10, UUID.class), rs.getString(11),
                instant(rs.getTimestamp(12)), instant(rs.getTimestamp(13)), rs.getObject(14, UUID.class));
    }

    private MemberData data(String text) {
        return text == null ? null : json.readValue(text, MemberData.class);
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }

    private Optional<Row> find(UUID id, boolean lock) {
        return db.jdbc().sql(COLUMNS + "where id = ?" + (lock ? " for update" : "")).param(id).query(this::row).optional();
    }

    // --- Family ---

    @Override
    public FamilyChanges changes(UUID memberId) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            access.requireFamily(account, me, memberId);
            access.requireSee(account, memberId);
            return familyChanges(memberId, me);
        });
    }

    @Override
    public FamilyChanges myChanges() {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> familyChanges(myRecord(account), me));
    }

    private FamilyChanges familyChanges(UUID memberId, Set<UUID> me) {
        List<Row> rows = db.jdbc().sql(COLUMNS + """
                where member_id = ? and status <> 'withdrawn'
                order by (status = 'submitted') desc, submitted_at desc, id limit ?""")
                .params(memberId, RESOLVED_SHOWN + 1).query(this::row).list();
        return new FamilyChanges(rows.stream().map(r -> familyChange(r, me)).toList(), reads.memberData(memberId),
                reads.askSchool());
    }

    @Override
    public Change submit(UUID memberId, NewChange change) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            UUID person = access.requireFamily(account, me, memberId);
            access.requireSee(account, memberId);
            access.requireDeliver(account, memberId);
            return doSubmit(account, person, memberId, change, me);
        });
    }

    @Override
    public Change submitMine(NewChange change) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            UUID person = myRecord(account);
            return doSubmit(account, person, person, change, me);
        });
    }

    private Change doSubmit(UUID account, UUID person, UUID memberId, NewChange n, Set<UUID> me) {
        if (n == null || n.id() == null) {
            throw MemberDataRules.invalid(List.of("id"));
        }
        // Submissions for the same member are served in turn.
        reads.block("member-data/" + memberId);
        Optional<Row> existing = find(n.id(), false);
        if (existing.isPresent()) {
            // A retry of the same submission returns it; an id already used for something else is refused.
            if (!existing.get().memberId().equals(memberId) || !existing.get().accountId().equals(account)) {
                throw new BusinessError("invalid-request", 400);
            }
            return familyChange(existing.get(), me);
        }
        MemberDataRules.validate(n, reads.askSchool(), reads.today());
        List<String> fields = MemberDataChanges.FIELDS.stream().filter(n.fields()::contains).toList();
        db.jdbc().sql("update member_data_change_request set status = 'withdrawn', version = version + 1 where member_id = ? and status = 'submitted'")
                .param(memberId).update();
        db.jdbc().sql("""
                insert into member_data_change_request (id, tenant_id, member_id, status, fields, before, proposed, account_id,
                  submitter_person_id, capacity, submitted_at)
                values (?, ?, ?, 'submitted', ?, ?::jsonb, ?::jsonb, ?, ?, ?, ?)""")
                .params(n.id(), CurrentContext.tenantRequired(), memberId, fields.toArray(String[]::new),
                        json.writeValueAsString(MemberDataRules.only(n.before(), fields)),
                        json.writeValueAsString(MemberDataRules.only(n.value(), fields)), account, person,
                        person.equals(memberId) ? HOLDER : GUARDIAN, reads.now())
                .update();
        return familyChange(find(n.id(), false).orElseThrow(), me);
    }

    // --- Kraal ---

    /** Whose changes the account decides (S86). The inbox and its number in the kraal summary (package 09) both decide here. */
    static Set<UUID> reviewable(UUID account, Permissions permissions) {
        return new HashSet<>(permissions.objectsWith(account, Relations.REVIEW_AS_SECRETARY, "member"));
    }

    @Override
    public List<Summary> inbox() {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        Set<UUID> reviewable = reviewable(account, permissions);
        if (reviewable.isEmpty() && permissions.objectsWith(account, Relations.VIEW_ROSTER, "section").isEmpty()) {
            throw new Forbidden();
        }
        return db.tx().inGroup(() -> {
            List<Summary> r = new ArrayList<>();
            for (Row q : db.jdbc().sql(COLUMNS + "where status = 'submitted' order by submitted_at, id").query(this::row).list()) {
                if (reviewable.contains(q.memberId())) {
                    r.add(new Summary(q.id(), member(q.memberId()), q.fields(), q.submittedAt()));
                }
            }
            return r;
        });
    }

    @Override
    public Change change(UUID id) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            Row q = find(id, false).orElseThrow(Reads::notFound);
            requireReview(account, q.memberId());
            return kraalChange(q, me);
        });
    }

    @Override
    public Change resolve(UUID id, List<Decision> decisions) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            // Locks the request: two people deciding at once are served in turn, and only the first counts.
            Row q = find(id, true).orElseThrow(Reads::notFound);
            requireReview(account, q.memberId());
            List<Decision> checked = MemberDataRules.decisions(q.fields(), decisions);
            String to = MemberDataRules.status(checked);
            ChangeRequestStateMachine.check(q.status(), to);
            // The person's row is locked too: what is shown as "current at resolution" is what was replaced.
            db.jdbc().sql("select id from person where id = ? for update").param(q.memberId()).query(UUID.class).single();
            MemberData current = MemberDataRules.only(reads.memberData(q.memberId()), q.fields());
            List<String> approved = checked.stream().filter(d -> APPROVE.equals(d.decision())).map(Decision::field).toList();
            for (String field : approved) {
                write(q.memberId(), field, MemberDataRules.get(q.proposed(), field));
            }
            Timestamp now = reads.now();
            if (!approved.isEmpty()) {
                db.jdbc().sql("update person set version = version + 1, updated_at = ? where id = ?").params(now, q.memberId()).update();
            }
            db.jdbc().sql("""
                    update member_data_change_request set status = ?, decisions = ?::jsonb, current_at_resolution = ?::jsonb,
                      resolved_at = ?, resolved_by = ?, resolver_person_id = ?, version = version + 1
                    where id = ?""")
                    .params(to, json.writeValueAsString(checked), json.writeValueAsString(current), now, account,
                            me.stream().findFirst().orElse(null), id)
                    .update();
            if (!approved.isEmpty()) {
                boolean outside = approved.contains(BIRTH_DATE)
                        && reads.outsideSectionAge(q.memberId(), q.proposed().birthDate());
                outbox.publish(Event.of("groups.member-data-changed.v1", Map.of("changeRequestId", id.toString(),
                        "memberId", q.memberId().toString(), "fields", approved, "outsideSectionAge", outside)));
            }
            outbox.publish(resolved(id, q.memberId()));
            return kraalChange(find(id, false).orElseThrow(), me);
        });
    }

    /** Package 11: tells that a request about a member was answered, never which kind nor what was decided. */
    static Event resolved(UUID request, UUID member) {
        return Event.of("groups.member-request-resolved.v1", Map.of("changeRequestId", request.toString(),
                "memberId", member.toString()));
    }

    // --- Helpers ---

    private void write(UUID member, String field, Object value) {
        switch (field) {
            case NAME -> db.jdbc().sql("update person set name = ? where id = ?").params(value, member).update();
            case SURNAMES -> db.jdbc().sql("update person set surnames = ? where id = ?").params(value, member).update();
            case BIRTH_DATE -> db.jdbc().sql("update person set birth_date = ? where id = ?").params(value, member).update();
            case PHONE -> db.jdbc().sql("update person set phone = ? where id = ?").params(value, member).update();
            case SCHOOL -> db.jdbc().sql("update person set school = ? where id = ?").params(value, member).update();
            case ADDRESS -> {
                Address a = (Address) value;
                db.jdbc().sql("update person set address_line = ?, postal_code = ?, municipality = ?, province = ? where id = ?")
                        .params(a == null ? null : a.line(), a == null ? null : a.postalCode(),
                                a == null ? null : a.municipality(), a == null || a.province() == null || a.province().isBlank() ? null : a.province(),
                                member)
                        .update();
            }
            default -> throw new IllegalArgumentException("Unknown field");
        }
    }

    /** The secretary and the group coordination; the rest of the group get 403, another group's request does not exist. */
    private void requireReview(UUID account, UUID member) {
        if (!access.can(account, Relations.REVIEW_AS_SECRETARY, member)) {
            throw new Forbidden();
        }
    }

    private UUID myRecord(UUID account) {
        UUID person = reads.holderRecord(account).orElseThrow(() -> new BusinessError("not-a-holder", 404));
        if (!access.can(account, Relations.HOLDER, person)) {
            throw new BusinessError("not-a-holder", 404);
        }
        return person;
    }

    private Member member(UUID id) {
        Reads.Person p = reads.personOrError(id);
        return new Member(id, p.name(), p.surnames(), reads.section(id).orElse(null));
    }

    private Submitter submitter(UUID person, Set<UUID> me) {
        if (person == null) {
            return null;
        }
        return reads.person(person).map(p -> new Submitter(person, p.name(), p.surnames(), me.contains(person))).orElse(null);
    }

    /** The family's view: what it sent, the decisions and their reasons. Nothing of who in the kraal decided. */
    private Change familyChange(Row q, Set<UUID> me) {
        return new Change(q.id(), q.status(), null, q.fields(), q.before(), null, q.proposed(), null, q.decisions(),
                q.submittedAt(), submitter(q.submitterPersonId(), me), null, false, q.resolvedAt(), null, false);
    }

    private Change kraalChange(Row q, Set<UUID> me) {
        boolean open = ChangeRequestStateMachine.SUBMITTED.equals(q.status());
        MemberData current = open || q.atResolution() == null
                ? MemberDataRules.only(reads.memberData(q.memberId()), q.fields()) : q.atResolution();
        boolean birth = q.fields().contains(BIRTH_DATE);
        boolean outside = birth && (open || q.decisions().stream().anyMatch(d -> BIRTH_DATE.equals(d.field()) && APPROVE.equals(d.decision())))
                && reads.outsideSectionAge(q.memberId(), q.proposed().birthDate());
        return new Change(q.id(), q.status(), member(q.memberId()), q.fields(), q.before(), current, q.proposed(),
                MemberDataRules.differing(q.fields(), q.before(), current), q.decisions(), q.submittedAt(),
                submitter(q.submitterPersonId(), me), q.capacity(), outside, q.resolvedAt(), submitter(q.resolverPersonId(), me),
                open);
    }
}
