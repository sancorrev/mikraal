package app.mikraal.groups.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Forbidden;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.Documents;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Renewals;
import app.mikraal.groups.api.Rounds;
import app.mikraal.groups.api.Signatures;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.language.Language;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 10, second part: the families' renewal and its tracking in the kraal. Who renews is computed when asked
 * (the current members of the open round placed in the new round, {@link RoundsJdbc#placed}); a row per member and
 * round appears with the first step saved, and two guardians who start at once share it. Each step keeps who saved it
 * and in what capacity, so whoever turns 18 halfway goes on with the same renewal. Saving needs the version the app had
 * in front of it: whoever saved in between makes the other get a 409 instead of losing what they wrote. The consents
 * are signatures of package 06 with the new round. Never any health data: the health step keeps unchanged/changed.
 * Events carry identifiers only.
 */
final class RenewalsJdbc implements Renewals {

    private static final int MAX_SIGNATURES = 10;
    private static final List<String> TRACKED = List.of(COMPLETED, IN_PROGRESS, PENDING, NOT_CONTINUING, WITHDRAWN);
    private static final TypeReference<Map<String, StoredStep>> STEPS_TYPE = new TypeReference<>() {
    };

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final DocumentData data;
    private final DocumentAccess access;
    private final Permissions permissions;
    private final Audit audit;
    private final SignatureData signatures;
    private final SignaturesJdbc signing;
    private final RoundsJdbc rounds;
    private final RenewalReminders reminders;
    private final JsonMapper json;

    RenewalsJdbc(ModuleDb db, Outbox outbox, Reads reads, DocumentData data, DocumentAccess access, Permissions permissions,
                 Audit audit, SignatureData signatures, SignaturesJdbc signing, RoundsJdbc rounds,
                 RenewalReminders reminders, JsonMapper json) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.data = data;
        this.access = access;
        this.permissions = permissions;
        this.audit = audit;
        this.signatures = signatures;
        this.signing = signing;
        this.rounds = rounds;
        this.reminders = reminders;
        this.json = json;
    }

    /** A step as stored: answer, the change sent (data or health), who (account and person), capacity and when. */
    record StoredStep(String answer, UUID changeRequestId, UUID accountId, UUID personId, String capacity, String at) {
    }

    record Row(UUID memberId, String status, String decision, Map<String, StoredStep> steps, UUID targetSectionId,
               long version, Instant updatedAt, UUID completerPersonId, String completerCapacity, Instant completedAt,
               Instant decidedAt) {

        boolean done(String step) {
            return steps.containsKey(step);
        }
    }

    private static final String COLUMNS = """
            select member_id, status, decision, steps::text, target_section_id, version, updated_at, completer_person_id,
                   completer_capacity, completed_at, decided_at
            from renewal\s""";

    private Row row(ResultSet rs, int n) throws SQLException {
        Timestamp completed = rs.getTimestamp(10);
        Timestamp decided = rs.getTimestamp(11);
        return new Row(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), json.readValue(rs.getString(4), STEPS_TYPE),
                rs.getObject(5, UUID.class), rs.getLong(6), rs.getTimestamp(7).toInstant(), rs.getObject(8, UUID.class),
                rs.getString(9), completed == null ? null : completed.toInstant(), decided == null ? null : decided.toInstant());
    }

    private Optional<Row> find(UUID round, UUID member, boolean lock) {
        return db.jdbc().sql(COLUMNS + "where round_id = ? and member_id = ?" + (lock ? " for update" : ""))
                .params(round, member).query(this::row).optional();
    }

    private Map<UUID, Row> rows(UUID round, Collection<UUID> members) {
        Map<UUID, Row> r = new HashMap<>();
        if (members.isEmpty()) {
            return r;
        }
        db.jdbc().sql(COLUMNS + "where round_id = ? and member_id = any(?)").params(round, members.toArray(UUID[]::new))
                .query(this::row).list().forEach(x -> r.put(x.memberId(), x));
        return r;
    }

    /** Saving, completing and withdrawing the same member are served in turn. */
    static String lockKey(UUID member) {
        return "renewal/" + member;
    }

    private static String status(Row row) {
        return row == null ? PENDING : row.status();
    }

    /** The capacity in which the account acts for the member, by the server's clock in the group's time zone. */
    private String capacity(UUID person, UUID member) {
        if (person.equals(member)) {
            return Signatures.HOLDER;
        }
        return reads.adult(reads.personOrError(member).birthDate()) ? Signatures.ON_BEHALF : Signatures.GUARDIAN;
    }

    private boolean open(RoundsJdbc.Row round) {
        return !reads.today().isAfter(round.renewalDeadline());
    }

    // --- What a member needs to sign in the new round ---

    /** A read-and-sign type that applies to the member's section in the new round, with the answer that counts in it. */
    record ConsentRow(Documents.TypeInfo type, SignatureData.Head head, String wording, SignatureData.SignatureRow counting) {
    }

    private List<ConsentRow> consents(UUID round, UUID member, UUID section, String capacity,
                                      List<Documents.TypeInfo> types, Map<UUID, SignatureData.Head> heads,
                                      List<SignatureData.SignatureRow> newestFirst) {
        List<ConsentRow> r = new ArrayList<>();
        for (Documents.TypeInfo t : types) {
            SignatureData.Head head = heads.get(t.id());
            if (!DocumentData.READ_AND_SIGN.equals(t.documentClass()) || head == null || !DocumentData.applies(t, section)) {
                continue;
            }
            List<SignatureData.SignatureRow> ofType = newestFirst.stream()
                    .filter(s -> s.memberId().equals(member) && s.typeId().equals(t.id())).toList();
            r.add(new ConsentRow(t, head, SignaturesJdbc.wordingFor(capacity),
                    SignatureData.counting(ofType, t.validity(), round, head).orElse(null)));
        }
        return r;
    }

    private static boolean consentsDone(List<ConsentRow> consents) {
        return consents.stream().noneMatch(c -> c.type().mandatory() && c.counting() == null);
    }

    private List<ConsentRow> consentsOf(UUID round, UUID member, UUID section, String capacity) {
        return consents(round, member, section, capacity, data.types(false), signatures.heads(),
                signatures.signatures(List.of(member)));
    }

    // --- Gathering, inside the group's transaction ---

    /** A member of the account in the renewal, with what it can do. */
    record Gathered(RoundsJdbc.Placed placed, boolean isMe, String capacity, boolean canAct, boolean canSign,
                    boolean canHealth, Row row, List<ConsentRow> consents, List<String> whoCanSign, List<UUID> sharedWith) {

        UUID id() {
            return placed.member().id();
        }
    }

    record Snapshot(RoundsJdbc.Row round, List<Gathered> members) {
    }

    /** The members the account acts for, and whether it is its own record. */
    private Map<UUID, Boolean> membersOf(UUID account, Set<UUID> me) {
        Map<UUID, Boolean> mine = new LinkedHashMap<>();
        for (Reads.Mine p : reads.mine(account, me)) {
            if (!p.own() || access.can(account, Relations.HOLDER, p.id())) {
                mine.putIfAbsent(p.id(), p.own());
            }
        }
        return mine;
    }

    record ToRenew(RoundsJdbc.Row round, List<RoundsJdbc.Placed> members, Set<UUID> own) {
    }

    /**
     * For the family home: the members whose renewal the account can still do, without the steps, consents or texts
     * that only the renewal itself shows. Empty without a renewal open or past its deadline.
     */
    Optional<ToRenew> toRenew() {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        Optional<RoundsJdbc.Row> round = RoundsJdbc.renewalToAnswer(db, reads);
        if (round.isEmpty()) {
            return Optional.empty();
        }
        RoundsJdbc.Row r = round.get();
        record Left(Map<UUID, Boolean> mine, List<RoundsJdbc.Placed> members) {
        }
        Left left = db.tx().readOnly(() -> {
            Map<UUID, Boolean> mine = membersOf(account, me);
            Map<UUID, Row> rows = rows(r.id(), mine.keySet());
            return new Left(mine, rounds.placed(r, mine.keySet()).stream().filter(p -> p.renews() && !p.withdrawn()
                    && List.of(PENDING, IN_PROGRESS).contains(status(rows.get(p.member().id())))).toList());
        });
        // Asked without holding a connection.
        Set<UUID> can = access.which(account, Relations.CAN_SUBMIT_DOCUMENTS, left.members().stream().map(p -> p.member().id()).toList());
        return Optional.of(new ToRenew(r, left.members().stream().filter(p -> can.contains(p.member().id())).toList(),
                left.mine().entrySet().stream().filter(Map.Entry::getValue).map(Map.Entry::getKey)
                        .collect(java.util.stream.Collectors.toSet())));
    }

    private static Permissions.Check check(String relation, UUID member) {
        return new Permissions.Check(relation, FgaObject.member(member));
    }

    /** The account's members who renew and that it can see; only one if {@code only} is given. */
    private List<Gathered> gather(UUID account, Set<UUID> me, RoundsJdbc.Row round, UUID only) {
        Map<UUID, Boolean> mine = membersOf(account, me);
        List<RoundsJdbc.Placed> renewing = rounds.placed(round, mine.keySet()).stream().filter(RoundsJdbc.Placed::renews).toList();
        // In a single trip: meanwhile this holds a connection that other requests are waiting for.
        List<Permissions.Check> checks = new ArrayList<>();
        for (RoundsJdbc.Placed p : renewing) {
            UUID m = p.member().id();
            checks.add(check(Relations.CAN_VIEW, m));
            checks.add(check(Relations.CAN_SUBMIT_DOCUMENTS, m));
            if (only == null || only.equals(m)) {
                checks.add(check(Relations.CAN_SIGN, m));
                checks.add(check(Relations.VIEW_HEALTH, m));
            }
        }
        Set<Permissions.Check> can = permissions.allowed(account, checks);
        List<RoundsJdbc.Placed> placed = renewing.stream().filter(p -> can.contains(check(Relations.CAN_VIEW, p.member().id()))
                || can.contains(check(Relations.CAN_SUBMIT_DOCUMENTS, p.member().id()))).toList();
        List<UUID> ids = placed.stream().map(p -> p.member().id()).toList();
        // Siblings in the renewal: they share a current guardian, so their common data is confirmed once.
        Map<UUID, Set<UUID>> guardians = new HashMap<>();
        ids.forEach(m -> guardians.put(m, new HashSet<>(reads.guardians(m).stream().map(Reads.CurrentGuardian::guardianId).toList())));
        List<RoundsJdbc.Placed> wanted = placed.stream().filter(p -> only == null || p.member().id().equals(only)).toList();
        if (wanted.isEmpty()) {
            return List.of();
        }
        List<UUID> wantedIds = wanted.stream().map(p -> p.member().id()).toList();
        Map<UUID, Row> rows = rows(round.id(), wantedIds);
        List<Documents.TypeInfo> types = data.types(false);
        Map<UUID, SignatureData.Head> heads = signatures.heads();
        List<SignatureData.SignatureRow> all = signatures.signatures(wantedIds);
        List<Gathered> r = new ArrayList<>();
        for (RoundsJdbc.Placed p : wanted) {
            UUID m = p.member().id();
            UUID person = access.familyPerson(account, me, m).orElseThrow(Reads::notFound);
            String capacity = capacity(person, m);
            boolean act = can.contains(check(Relations.CAN_SUBMIT_DOCUMENTS, m));
            boolean sign = can.contains(check(Relations.CAN_SIGN, m));
            boolean health = act && can.contains(check(Relations.VIEW_HEALTH, m));
            List<UUID> shared = ids.stream().filter(o -> !o.equals(m))
                    .filter(o -> guardians.get(o).stream().anyMatch(guardians.get(m)::contains)).toList();
            r.add(new Gathered(p, mine.get(m), capacity, act, sign, health, rows.get(m),
                    consents(round.id(), m, p.to().id(), capacity, types, heads, all),
                    signing.whoCanSign(m, reads.personOrError(m)), shared));
        }
        return r;
    }

    /** Outside the group's transaction: the audit lives in its own module (health record opened since the renewal opened). */
    private Map<UUID, Boolean> opened(UUID account, Snapshot s) {
        Map<UUID, Boolean> r = new HashMap<>();
        for (Gathered g : s.members()) {
            if (g.canHealth()) {
                r.put(g.id(), audit.done(account, g.id(), HealthRecordsJdbc.AUDIT_DATA, HealthRecordsJdbc.READ,
                        s.round().renewalOpenedAt()));
            }
        }
        return r;
    }

    private Renewal build(UUID account, Set<UUID> me, Language language, UUID only) {
        Snapshot s = db.tx().inGroup(() -> rounds.withRenewalOpen()
                .map(r -> new Snapshot(r, gather(account, me, r, only))).orElse(null));
        if (s == null) {
            return null;
        }
        Map<UUID, Boolean> opened = opened(account, s);
        return db.tx().inGroup(() -> {
            RoundsJdbc.Row r = s.round();
            List<Member> members = new ArrayList<>();
            Map<String, Text> texts = new LinkedHashMap<>();
            for (Gathered g : s.members()) {
                members.add(member(g, me, opened.getOrDefault(g.id(), false)));
                if (language != null) {
                    for (ConsentRow c : g.consents()) {
                        texts.computeIfAbsent(c.head().textId() + "/" + c.wording(), k -> signing.served(c.head().textId(),
                                language, c.wording()).map(w -> new Text(c.head().textId(), w.wording(), w.language(), w.body(),
                                w.sha256())).orElse(null));
                    }
                }
            }
            return new Renewal(r.id(), r.name(), r.validFrom(), r.validTo(), r.renewalDeadline(), open(r), r.renewalOpenedAt(),
                    members, texts.values().stream().filter(java.util.Objects::nonNull).toList());
        });
    }

    private Member one(UUID account, Set<UUID> me, UUID member) {
        Renewal r = build(account, me, null, member);
        if (r == null || r.members().isEmpty()) {
            throw Reads.notFound();
        }
        return r.members().get(0);
    }

    // --- Family ---

    @Override
    public Renewal mine(Language language) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        Renewal r = build(account, me, language, null);
        // A family with nobody in the renewal (over the rovers' age, or seen by nobody) has no renewal to show.
        return r == null || r.members().isEmpty() ? null : r;
    }

    @Override
    public Member save(UUID memberId, StepAnswer a) {
        validate(a);
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        RoundsJdbc.Row round = db.tx().inGroup(() -> rounds.withRenewalOpen().orElseThrow(Reads::notFound));
        // Read before the group's transaction: the audit is its own module.
        boolean opened = HEALTH.equals(a.step()) && UNCHANGED.equals(a.answer())
                && audit.done(account, memberId, HealthRecordsJdbc.AUDIT_DATA, HealthRecordsJdbc.READ, round.renewalOpenedAt());
        db.tx().inGroup(() -> {
            reads.block(lockKey(memberId));
            RoundsJdbc.Row r = rounds.withRenewalOpen().filter(x -> x.id().equals(round.id())).orElseThrow(Reads::notFound);
            UUID person = access.requireFamily(account, me, memberId);
            RoundsJdbc.Placed placed = renewing(r, memberId);
            access.requireSee(account, memberId);
            requireNotWithdrawn(placed);
            Optional<Row> existing = find(r.id(), memberId, true);
            String status = status(existing.orElse(null));
            if (COMPLETED.equals(status)) {
                throw new BusinessError("renewal-already-completed", 409, Map.of("memberId", memberId.toString()));
            }
            if (!open(r)) {
                throw new BusinessError("renewal-closed", 409);
            }
            if (replay(existing.orElse(null), a, account, memberId)) {
                return;
            }
            long current = existing.map(Row::version).orElse(0L);
            if (current != a.version()) {
                throw new BusinessError("renewal-changed", 409, Map.<String, Object>of("version", current));
            }
            String capacity = capacity(person, memberId);
            String answer = a.answer();
            switch (a.step()) {
                case CONSENTS -> {
                    // Signatures of package 06 for the new round and the member's section in it (the sign right is checked there).
                    for (NewSignature s : a.signatures()) {
                        signing.signInRound(new Signatures.NewSignatures(s.versionId(), s.language(), s.wording(), s.sha256(),
                                List.of(new Signatures.Item(s.id(), memberId, s.answer())), a.appVersion()), r.id(),
                                placed.to().id());
                    }
                    answer = Signatures.SIGNED;
                }
                case HEALTH -> {
                    access.requireDeliver(account, memberId);
                    if (!access.can(account, Relations.VIEW_HEALTH, memberId)) {
                        throw new BusinessError("missing-right", 403, Map.of("right", "view"));
                    }
                    if (UNCHANGED.equals(answer) && !opened) {
                        throw new BusinessError("health-record-not-opened", 409, Map.of("memberId", memberId.toString()));
                    }
                    if (CHANGED.equals(answer)) {
                        requireChange("health_change_request", a.changeRequestId(), memberId);
                    }
                }
                case DATA -> {
                    access.requireDeliver(account, memberId);
                    if (CHANGED.equals(answer)) {
                        requireChange("member_data_change_request", a.changeRequestId(), memberId);
                    }
                }
                default -> access.requireDeliver(account, memberId);
            }
            String next = RenewalStateMachine.afterStep(status, a.step(), answer);
            RenewalStateMachine.check(status, next, memberId);
            Timestamp now = reads.now();
            Map<String, StoredStep> steps = new LinkedHashMap<>(existing.map(Row::steps).orElse(Map.of()));
            steps.put(a.step(), new StoredStep(answer, CHANGED.equals(a.answer()) ? a.changeRequestId() : null, account, person,
                    capacity, now.toInstant().toString()));
            String decision = DECISION.equals(a.step()) ? answer : existing.map(Row::decision).orElse(null);
            boolean consents = consentsDone(consentsOf(r.id(), memberId, placed.to().id(), capacity));
            String step = NOT_CONTINUING.equals(next) ? SUMMARY : RenewalStateMachine.currentStep(decision != null,
                    steps.containsKey(DATA), steps.containsKey(HEALTH), steps.containsKey(DOCUMENTS), consents);
            String stepsJson = json.writeValueAsString(steps);
            if (existing.isEmpty()) {
                int inserted = db.jdbc().sql("""
                        insert into renewal (tenant_id, round_id, member_id, status, decision, current_step, steps, version,
                          started_by, started_at, updated_at, decided_at)
                        values (?, ?, ?, ?, ?, ?, ?::jsonb, 1, ?, ?, ?, ?) on conflict do nothing""")
                        .params(CurrentContext.tenantRequired(), r.id(), memberId, next, decision, step, stepsJson, account, now,
                                now, NOT_CONTINUING.equals(next) ? now : null)
                        .update();
                if (inserted == 0) {
                    throw new BusinessError("renewal-changed", 409, Map.<String, Object>of("version", 1));
                }
            } else {
                db.jdbc().sql("""
                        update renewal set status = ?, decision = ?, current_step = ?, steps = ?::jsonb, version = version + 1,
                          updated_at = ?, decided_at = case when ? = 'not_continuing' then coalesce(decided_at, ?) end
                        where round_id = ? and member_id = ? and version = ?""")
                        .params(next, decision, step, stepsJson, now, next, now, r.id(), memberId, current).update();
            }
        });
        return one(account, me, memberId);
    }

    /** The same answer again from the same account (a retry): nothing changes. */
    private boolean replay(Row row, StepAnswer a, UUID account, UUID member) {
        if (CONSENTS.equals(a.step())) {
            return a.signatures().stream().allMatch(s -> signatures.signature(s.id())
                    .filter(x -> x.accountId().equals(account) && x.memberId().equals(member)).isPresent());
        }
        if (row == null) {
            return false;
        }
        StoredStep s = row.steps().get(a.step());
        return s != null && account.equals(s.accountId()) && s.answer().equals(a.answer())
                && java.util.Objects.equals(s.changeRequestId(), CHANGED.equals(a.answer()) ? a.changeRequestId() : null)
                && (!DECISION.equals(a.step()) || a.answer().equals(row.decision()));
    }

    /** «Changed» points to a change the family already sent for that member (package 07 or 08). */
    private void requireChange(String table, UUID id, UUID member) {
        if (!db.jdbc().sql("select exists (select 1 from " + table + " where id = ? and member_id = ?)").params(id, member)
                .query(Boolean.class).single()) {
            throw MemberDataRules.invalid(List.of("changeRequestId"));
        }
    }

    /** The member renews in that round (a current member placed in a section of the new round); otherwise 404. */
    private RoundsJdbc.Placed renewing(RoundsJdbc.Row round, UUID member) {
        return rounds.placed(round, Set.of(member)).stream().filter(RoundsJdbc.Placed::renews).findFirst()
                .orElseThrow(Reads::notFound);
    }

    private static void requireNotWithdrawn(RoundsJdbc.Placed placed) {
        if (placed.withdrawn()) {
            throw RoundsJdbc.withdrawn(placed.member().id());
        }
    }

    @Override
    public Member complete(UUID memberId) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        db.tx().inGroup(() -> {
            // The round does not turn over meanwhile: either it moves this member or this does.
            reads.blockShared(RoundsJdbc.lockKey());
            reads.block(lockKey(memberId));
            RoundsJdbc.Row r = rounds.withRenewalOpen().orElseThrow(Reads::notFound);
            UUID person = access.requireFamily(account, me, memberId);
            RoundsJdbc.Placed placed = renewing(r, memberId);
            access.requireSee(account, memberId);
            requireNotWithdrawn(placed);
            Optional<Row> existing = find(r.id(), memberId, true);
            if (existing.filter(x -> COMPLETED.equals(x.status())).isPresent()) {
                return;
            }
            if (!open(r)) {
                throw new BusinessError("renewal-closed", 409);
            }
            access.requireDeliver(account, memberId);
            Row row = existing.orElse(null);
            String capacity = capacity(person, memberId);
            boolean consents = consentsDone(consentsOf(r.id(), memberId, placed.to().id(), capacity));
            List<String> missing = RenewalStateMachine.missing(row == null ? null : row.decision(),
                    row != null && row.done(DATA), row != null && row.done(HEALTH), consents);
            if (!missing.isEmpty()) {
                throw new BusinessError("renewal-incomplete", 409, Map.<String, Object>of("missing", missing));
            }
            RenewalStateMachine.check(row.status(), COMPLETED, memberId);
            // The membership of the new round starts the first day of the round, in the group's time zone (or now, if
            // the round already started); the current one ends then. Nothing is overwritten: the history stays.
            Timestamp now = reads.now();
            Timestamp first = Timestamp.from(r.validFrom().atStartOfDay(reads.zone()).toInstant());
            Timestamp start = first.after(now) ? first : now;
            db.jdbc().sql("""
                    update membership set valid_to = ?
                    where person_id = ? and role = 'member' and valid_from < ? and (valid_to is null or valid_to > ?)""")
                    .params(start, memberId, start, start).update();
            db.jdbc().sql("""
                    insert into membership (id, tenant_id, person_id, section_id, round_id, role, valid_from)
                    values (?, ?, ?, ?, ?, 'member', ?)""")
                    .params(Ids.newId(), CurrentContext.tenantRequired(), memberId, placed.to().id(), r.id(), start).update();
            db.jdbc().sql("""
                    update renewal set status = 'completed', target_section_id = ?, completed_by = ?, completer_person_id = ?,
                      completer_capacity = ?, completed_at = ?, current_step = 'summary', version = version + 1, updated_at = ?
                    where round_id = ? and member_id = ?""")
                    .params(placed.to().id(), account, person, capacity, now, now, r.id(), memberId).update();
            outbox.publish(Event.of("groups.renewal-completed.v1", Map.of("roundId", r.id().toString(),
                    "memberId", memberId.toString(), "sectionId", placed.to().id().toString())));
            if (!r.planned()) {
                // The round is already the open one: the permissions move with this member, not with the turnover.
                rounds.sectionChanged(r.id(), memberId, placed.member().sectionId(), placed.to().id());
            }
        });
        return one(account, me, memberId);
    }

    private static void validate(StepAnswer a) {
        if (a == null) {
            throw new BusinessError("invalid-request", 400);
        }
        List<String> wrong = new ArrayList<>();
        if (a.version() == null || a.version() < 0) {
            wrong.add("version");
        }
        if (a.step() == null || !STEPS.contains(a.step())) {
            wrong.add("step");
            throw MemberDataRules.invalid(wrong);
        }
        if (CONSENTS.equals(a.step())) {
            Set<UUID> ids = new HashSet<>();
            if (a.answer() != null || a.changeRequestId() != null) {
                wrong.add("answer");
            }
            if (a.signatures() == null || a.signatures().isEmpty() || a.signatures().size() > MAX_SIGNATURES
                    || a.signatures().stream().anyMatch(s -> s == null || s.id() == null || s.versionId() == null || !ids.add(s.id()))
                    || (a.appVersion() != null && a.appVersion().length() > 40)) {
                wrong.add("signatures");
            }
        } else {
            List<String> allowed = switch (a.step()) {
                case DECISION -> List.of(CONTINUES, NOT_CONTINUING_ANSWER);
                case DOCUMENTS -> List.of(REVIEWED, LATER);
                default -> List.of(UNCHANGED, CHANGED);
            };
            if (a.answer() == null || !allowed.contains(a.answer())) {
                wrong.add("answer");
            }
            boolean withChange = CHANGED.equals(a.answer());
            if (withChange != (a.changeRequestId() != null)) {
                wrong.add("changeRequestId");
            }
            if (a.signatures() != null) {
                wrong.add("signatures");
            }
        }
        if (!wrong.isEmpty()) {
            throw MemberDataRules.invalid(wrong);
        }
    }

    // --- Kraal ---

    @Override
    public Tracking tracking(UUID roundId, String only) {
        if (only != null && !TRACKED.contains(only)) {
            throw MemberDataRules.invalid(List.of("status"));
        }
        UUID account = DocumentAccess.account();
        FgaObject group = FgaObject.group(CurrentContext.tenantRequired());
        boolean full = permissions.can(account, Relations.MANAGE_ROUNDS, group);
        if (!full && !permissions.can(account, Relations.MANAGE_FAMILIES, group)) {
            throw new Forbidden();
        }
        return db.tx().inGroup(() -> {
            RoundsJdbc.Row r = rounds.findRound(roundId).orElseThrow(Reads::notFound);
            if (!r.renewalOpen() || !(r.planned() || Rounds.OPEN.equals(r.status()))) {
                throw new BusinessError("renewal-not-open", 409);
            }
            List<RoundsJdbc.Placed> placed = rounds.placed(r).stream().filter(RoundsJdbc.Placed::renews).toList();
            Map<UUID, Row> rows = rows(r.id(), placed.stream().map(p -> p.member().id()).toList());
            Map<UUID, List<RoundsJdbc.Placed>> bySection = new LinkedHashMap<>();
            placed.stream().sorted(Comparator.comparingInt((RoundsJdbc.Placed p) -> p.to().minAge())
                            .thenComparingInt(p -> p.to().maxAge()).thenComparing(p -> p.to().id()))
                    .forEach(p -> bySection.computeIfAbsent(p.to().id(), k -> new ArrayList<>()).add(p));
            RenewalReminders.Audience audience = full ? reminders.audience(r.id(), unfinished(placed, rows)) : null;
            int[] totals = new int[TRACKED.size()];
            List<TrackedSection> sections = new ArrayList<>();
            for (List<RoundsJdbc.Placed> in : bySection.values()) {
                int[] counts = new int[TRACKED.size()];
                List<TrackedMember> members = new ArrayList<>();
                in.stream().sorted(Comparator.comparing((RoundsJdbc.Placed p) -> p.member().name())
                        .thenComparing(p -> p.member().surnames()).thenComparing(p -> p.member().id())).forEach(p -> {
                            Row row = rows.get(p.member().id());
                            String status = p.withdrawn() ? WITHDRAWN : status(row);
                            counts[TRACKED.indexOf(status)]++;
                            totals[TRACKED.indexOf(status)]++;
                            boolean leaves = NOT_CONTINUING.equals(status) || WITHDRAWN.equals(status);
                            if ((full || leaves) && (only == null || only.equals(status))) {
                                members.add(new TrackedMember(p.member().id(), p.member().name(), p.member().surnames(),
                                        RoundsJdbc.section(p.from()), status, row == null ? null : row.updatedAt(),
                                        row == null || p.withdrawn() ? null : row.completedAt(),
                                        row == null ? null : row.decidedAt(), p.member().lastDay(),
                                        audience == null ? null : audience.lastReminder(p.member().id())));
                            }
                        });
                sections.add(new TrackedSection(RoundsJdbc.section(in.get(0).to()), counts(counts), members));
            }
            return new Tracking(r.id(), r.name(), r.renewalDeadline(), r.renewalOpenedAt(), full, counts(totals),
                    audience == null ? null : audience.remindable().size(), sections);
        });
    }

    private static Counts counts(int[] c) {
        return new Counts(c[0], c[1], c[2], c[3], c[4]);
    }

    /** Not started or halfway: who a reminder is for. */
    private static List<UUID> unfinished(List<RoundsJdbc.Placed> placed, Map<UUID, Row> rows) {
        return placed.stream().filter(p -> !p.withdrawn()).map(p -> p.member().id())
                .filter(m -> List.of(PENDING, IN_PROGRESS).contains(status(rows.get(m)))).toList();
    }

    @Override
    public ReminderResult remind(UUID roundId, List<UUID> memberIds) {
        permissions.require(DocumentAccess.account(), Relations.MANAGE_ROUNDS, FgaObject.group(CurrentContext.tenantRequired()));
        if (memberIds != null && (memberIds.contains(null) || new HashSet<>(memberIds).size() != memberIds.size())) {
            throw MemberDataRules.invalid(List.of("memberIds"));
        }
        RenewalReminders.Audience to = db.tx().inGroup(() -> {
            RoundsJdbc.Row r = rounds.findRound(roundId).orElseThrow(Reads::notFound);
            rounds.requireRenewalOpen(r);
            if (!open(r)) {
                throw new BusinessError("renewal-deadline-passed", 409);
            }
            List<RoundsJdbc.Placed> placed = rounds.placed(r).stream().filter(RoundsJdbc.Placed::renews).toList();
            List<UUID> all = placed.stream().map(p -> p.member().id()).toList();
            if (memberIds != null && !new HashSet<>(all).containsAll(memberIds)) {
                throw MemberDataRules.invalid(List.of("memberIds"));
            }
            // Someone may have finished in between: only those still unfinished.
            return reminders.audience(r.id(), unfinished(placed, rows(r.id(), all)).stream()
                    .filter(m -> memberIds == null || memberIds.contains(m)).toList());
        });
        return reminders.send(roundId, to);
    }

    /** Package 11: what is still to be done in that round, by its deadline of now (S145), inside the group's transaction. */
    Optional<app.mikraal.groups.api.NotificationAudiences.ToDo> toDo(UUID roundId, Collection<UUID> among) {
        return rounds.withRenewalOpen().filter(r -> r.id().equals(roundId) && open(r))
                .map(r -> new app.mikraal.groups.api.NotificationAudiences.ToDo(r.renewalDeadline(), new HashSet<>(unfinishedOf(r, among))))
                .filter(t -> !t.members().isEmpty());
    }

    private List<UUID> unfinishedOf(RoundsJdbc.Row r, Collection<UUID> among) {
        List<RoundsJdbc.Placed> placed = (among == null ? rounds.placed(r) : rounds.placed(r, new HashSet<>(among))).stream()
                .filter(RoundsJdbc.Placed::renews).toList();
        return unfinished(placed, rows(r.id(), placed.stream().map(p -> p.member().id()).toList()));
    }

    /** Package 11: the reminders of the calendar, for the active group and inside its transaction. */
    int remindDue() {
        return rounds.withRenewalOpen().filter(r -> FamilyRemindersTask.remindToday(reads.today(),
                        r.renewalOpenedAt().atZone(reads.zone()).toLocalDate(), r.renewalDeadline()))
                .map(r -> reminders.send(r.id(), reminders.audience(r.id(), unfinishedOf(r, null))).reminded()).orElse(0);
    }

    /**
     * Package 09: members who do not continue in the open renewal, for the secretary's summary. Without a renewal open
     * the area is a zero (it is the secretary's area all year), with no round to filter by.
     */
    app.mikraal.platform.pending.ReviewQueueProvider.Queue notContinuing() {
        return db.tx().readOnly(() -> rounds.withRenewalOpen().map(r -> db.jdbc().sql("""
                        select count(*), min(decided_at) from renewal r where round_id = ? and status = 'not_continuing'
                          and not exists (select 1 from withdrawal w where w.member_id = r.member_id)""")
                .param(r.id()).query((rs, n) -> {
                    Timestamp oldest = rs.getTimestamp(2);
                    return new app.mikraal.platform.pending.ReviewQueueProvider.Queue(rs.getInt(1),
                            oldest == null ? null : oldest.toInstant(), "renewal-tracking",
                            Map.of("roundId", r.id().toString(), "status", NOT_CONTINUING));
                }).single()).orElse(new app.mikraal.platform.pending.ReviewQueueProvider.Queue(0, null, "renewal-tracking",
                Map.of())));
    }

    // --- Views ---

    private Member member(Gathered g, Set<UUID> me, boolean healthOpened) {
        RoundsJdbc.Placed p = g.placed();
        Row row = g.row();
        String status = p.withdrawn() ? NOT_CONTINUING : status(row);
        Map<String, StoredStep> steps = row == null ? Map.of() : row.steps();
        boolean consents = consentsDone(g.consents());
        boolean completed = COMPLETED.equals(status);
        String decision = row == null ? null : row.decision();
        List<String> missing = completed || p.withdrawn() ? List.of()
                : RenewalStateMachine.missing(decision, steps.containsKey(DATA), steps.containsKey(HEALTH), consents);
        String current = completed || NOT_CONTINUING.equals(status) ? SUMMARY
                : RenewalStateMachine.currentStep(decision != null, steps.containsKey(DATA), steps.containsKey(HEALTH),
                        steps.containsKey(DOCUMENTS), consents);
        List<Consent> consentViews = g.consents().stream().map(c -> {
            SignatureData.SignatureRow s = c.counting();
            return new Consent(c.type().id(), c.type().name(), c.type().answerKind(), c.type().mandatory(), c.head().textId(),
                    c.wording(), s == null ? null : s.answer(),
                    s == null ? null : actor(s.signerPersonId(), s.capacity(), s.signedAt(), me));
        }).toList();
        Steps view = new Steps(step(steps.get(DECISION), me), step(steps.get(DATA), me), step(steps.get(HEALTH), me),
                step(steps.get(DOCUMENTS), me));
        Families.Section to = RoundsJdbc.section(p.to());
        return new Member(new Person(p.member().id(), p.member().name(), p.member().surnames()), g.isMe(),
                RoundsJdbc.section(p.from()), to, status, current, row == null ? 0 : row.version(), view, consentViews, missing,
                g.canAct() && !p.withdrawn(), g.canSign() && !p.withdrawn(), g.canHealth() && !p.withdrawn(), healthOpened, g.canSign() ? List.of() : g.whoCanSign(), g.sharedWith(),
                completed ? row.completedAt() : null,
                completed ? actor(row.completerPersonId(), row.completerCapacity(), row.completedAt(), me) : null, p.withdrawn());
    }

    private Step step(StoredStep s, Set<UUID> me) {
        return s == null ? null : new Step(s.answer(), s.changeRequestId(), actor(s.personId(), s.capacity(), Instant.parse(s.at()), me));
    }

    private Actor actor(UUID person, String capacity, Instant at, Set<UUID> me) {
        String name = person == null ? "" : reads.person(person).map(Reads.Person::name).orElse("");
        return new Actor(name, person != null && me.contains(person), capacity, at);
    }
}
