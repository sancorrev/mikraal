package app.mikraal.groups.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Rounds;
import app.mikraal.platform.context.CurrentContext;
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
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Package 10, first part: planning the next round and opening its renewal. Who is in the renewal is computed when
 * asked: the current members of the open round, placed with {@link RenewalRules}. Nothing about the families is
 * stored when the renewal opens; the state per member comes with the second part. Events carry identifiers and dates
 * only.
 */
final class RoundsJdbc implements Rounds {

    private static final int LISTED = 50;
    private static final int MAX_NAME = 40;
    private static final int MAX_CAPACITY = 999;
    private static final String PENDING_SETUP = "pending_setup";

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final DocumentAccess access;
    private final Permissions permissions;

    RoundsJdbc(ModuleDb db, Outbox outbox, Reads reads, DocumentAccess access, Permissions permissions) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.access = access;
        this.permissions = permissions;
    }

    record Row(UUID id, String name, LocalDate validFrom, LocalDate validTo, String status, LocalDate renewalDeadline,
               Instant renewalOpenedAt, UUID renewalOpenerPersonId) {

        boolean planned() {
            return PENDING_SETUP.equals(status);
        }

        boolean renewalOpen() {
            return renewalOpenedAt != null;
        }
    }

    private static final String COLUMNS = """
            select id, name, valid_from, valid_to, status, renewal_deadline, renewal_opened_at, renewal_opener_person_id
            from round\s""";

    private static Row row(ResultSet rs, int n) throws SQLException {
        Timestamp opened = rs.getTimestamp(7);
        return new Row(rs.getObject(1, UUID.class), rs.getString(2), rs.getObject(3, LocalDate.class),
                rs.getObject(4, LocalDate.class), rs.getString(5), rs.getObject(6, LocalDate.class),
                opened == null ? null : opened.toInstant(), rs.getObject(8, UUID.class));
    }

    private Optional<Row> find(UUID id) {
        return db.jdbc().sql(COLUMNS + "where id = ?").param(id).query(RoundsJdbc::row).optional();
    }

    private Row planned(UUID id) {
        Row r = find(id).orElseThrow(Reads::notFound);
        if (!r.planned()) {
            throw new BusinessError("round-not-planned", 409);
        }
        return r;
    }

    private UUID requireManage() {
        UUID account = DocumentAccess.account();
        permissions.require(account, Relations.MANAGE_ROUNDS, FgaObject.group(CurrentContext.tenantRequired()));
        return account;
    }

    /** Operations that change rounds are served in turn within a group: overlaps and the single open renewal. */
    private void serialize() {
        reads.block("rounds/" + CurrentContext.tenantRequired());
    }

    // --- Reads ---

    @Override
    public List<Round> rounds() {
        requireManage();
        return db.tx().inGroup(() -> db.jdbc().sql(COLUMNS + "order by valid_from desc, id limit ?").param(LISTED)
                .query(RoundsJdbc::row).list().stream().map(r -> view(r, false)).toList());
    }

    @Override
    public Round round(UUID id) {
        requireManage();
        return db.tx().inGroup(() -> view(find(id).orElseThrow(Reads::notFound), true));
    }

    // --- Changes ---

    @Override
    public Round create(NewRound n) {
        UUID account = requireManage();
        if (n == null || n.id() == null) {
            throw MemberDataRules.invalid(List.of("id"));
        }
        return db.tx().inGroup(() -> {
            serialize();
            Optional<Row> existing = find(n.id());
            if (existing.isPresent()) {
                return view(existing.get(), true);
            }
            validate(n.name(), n.validFrom(), n.validTo(), n.renewalDeadline(), n.sections());
            checkPlace(n.id(), n.validFrom(), n.validTo());
            int inserted = db.jdbc().sql("""
                    insert into round (id, tenant_id, name, valid_from, valid_to, status, renewal_deadline, created_by, created_at)
                    values (?, ?, ?, ?, ?, 'pending_setup', ?, ?, ?) on conflict (id) do nothing""")
                    .params(n.id(), CurrentContext.tenantRequired(), n.name().strip(), n.validFrom(), n.validTo(),
                            n.renewalDeadline(), account, reads.now())
                    .update();
            if (inserted == 0) {
                // The id exists in another group: it is not this one's to reuse.
                throw new BusinessError("invalid-request", 400);
            }
            Map<UUID, Integer> given = given(n.sections());
            db.jdbc().sql("""
                    insert into round_section (tenant_id, round_id, section_id, capacity)
                    select tenant_id, ?, id, capacity from section""")
                    .param(n.id()).update();
            setCapacities(n.id(), given);
            return view(find(n.id()).orElseThrow(), true);
        });
    }

    @Override
    public Round change(UUID id, RoundChange c) {
        requireManage();
        if (c == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return db.tx().inGroup(() -> {
            serialize();
            Row r = planned(id);
            if (r.renewalOpen()) {
                throw new BusinessError("renewal-already-open", 409, Map.of("roundId", id.toString()));
            }
            validate(c.name(), c.validFrom(), c.validTo(), c.renewalDeadline(), c.sections());
            checkPlace(id, c.validFrom(), c.validTo());
            db.jdbc().sql("""
                    update round set name = ?, valid_from = ?, valid_to = ?, renewal_deadline = ?, version = version + 1
                    where id = ?""")
                    .params(c.name().strip(), c.validFrom(), c.validTo(), c.renewalDeadline(), id).update();
            setCapacities(id, given(c.sections()));
            return view(find(id).orElseThrow(), true);
        });
    }

    @Override
    public Round stay(UUID roundId, UUID memberId, boolean stays) {
        UUID account = requireManage();
        return db.tx().inGroup(() -> {
            serialize();
            Row r = planned(roundId);
            Scope scope = scope(r);
            if (scope.members().stream().noneMatch(m -> m.id().equals(memberId))) {
                throw Reads.notFound();
            }
            // Once the family completed the renewal, the member's section in the new round is frozen.
            if (!frozen(roundId, Set.of(memberId)).isEmpty()) {
                throw new BusinessError("renewal-already-completed", 409, Map.of("memberId", memberId.toString()));
            }
            db.jdbc().sql("""
                    insert into round_stay (tenant_id, round_id, member_id, stays, set_by, set_at) values (?, ?, ?, ?, ?, ?)
                    on conflict (tenant_id, round_id, member_id) do update set stays = excluded.stays, set_by = excluded.set_by,
                      set_at = excluded.set_at, version = round_stay.version + 1
                    where round_stay.stays <> excluded.stays""")
                    .params(CurrentContext.tenantRequired(), roundId, memberId, stays, account, reads.now()).update();
            return view(find(roundId).orElseThrow(), true);
        });
    }

    @Override
    public Round openRenewal(UUID roundId, boolean acceptOverCapacity) {
        UUID account = requireManage();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            serialize();
            Row r = planned(roundId);
            if (r.renewalOpen()) {
                return view(r, true);
            }
            if (r.renewalDeadline() == null || r.renewalDeadline().isBefore(reads.today())) {
                throw new BusinessError("renewal-deadline-passed", 409);
            }
            Preview p = preview(r);
            if (p.overCapacity() && !acceptOverCapacity) {
                throw new BusinessError("renewal-over-capacity", 409, Map.of("sectionIds", p.sections().stream()
                        .filter(PreviewSection::overCapacity).map(s -> s.section().id().toString()).toList()));
            }
            db.jdbc().sql("select id from round where status = 'pending_setup' and renewal_opened_at is not null and id <> ?")
                    .param(roundId).query(UUID.class).optional().ifPresent(other -> {
                        throw new BusinessError("renewal-already-open", 409, Map.of("roundId", other.toString()));
                    });
            db.jdbc().sql("""
                    update round set renewal_opened_at = ?, renewal_opened_by = ?, renewal_opener_person_id = ?,
                      version = version + 1
                    where id = ?""")
                    .params(reads.now(), account, me.stream().sorted().findFirst().orElse(null), roundId).update();
            outbox.publish(Event.of("groups.round-opened.v1", Map.of("roundId", roundId.toString(),
                    "validFrom", r.validFrom().toString(), "validTo", r.validTo().toString(),
                    "renewalDeadline", r.renewalDeadline().toString())));
            return view(find(roundId).orElseThrow(), true);
        });
    }

    @Override
    public Round cancel(UUID roundId) {
        requireManage();
        return db.tx().inGroup(() -> {
            serialize();
            Row r = find(roundId).orElseThrow(Reads::notFound);
            if (CANCELLED.equals(r.status())) {
                return view(r, true);
            }
            if (!r.planned()) {
                throw new BusinessError("round-not-planned", 409);
            }
            if (r.renewalOpen()) {
                throw new BusinessError("renewal-already-open", 409, Map.of("roundId", roundId.toString()));
            }
            db.jdbc().sql("update round set status = 'cancelled', version = version + 1 where id = ?").param(roundId).update();
            return view(find(roundId).orElseThrow(), true);
        });
    }

    // --- Validation ---

    private void validate(String name, LocalDate from, LocalDate to, LocalDate deadline, List<SectionCapacity> sections) {
        List<String> wrong = new ArrayList<>();
        if (name == null || name.isBlank() || name.strip().length() > MAX_NAME) {
            wrong.add("name");
        }
        if (from == null) {
            wrong.add("validFrom");
        }
        if (to == null || (from != null && (!to.isAfter(from) || to.isAfter(from.plusMonths(13))))) {
            wrong.add("validTo");
        }
        LocalDate today = reads.today();
        if (deadline == null || deadline.isBefore(today) || (to != null && deadline.isAfter(to))) {
            wrong.add("renewalDeadline");
        }
        if (sections != null) {
            Set<UUID> seen = new HashSet<>();
            boolean bad = false;
            for (SectionCapacity s : sections) {
                if (s == null || s.sectionId() == null || !seen.add(s.sectionId())
                        || (s.capacity() != null && (s.capacity() < 0 || s.capacity() > MAX_CAPACITY))) {
                    bad = true;
                }
            }
            if (!bad && !seen.isEmpty() && db.jdbc().sql("select count(*) from section where id = any(?)")
                    .param(seen.toArray(UUID[]::new)).query(Long.class).single() != seen.size()) {
                bad = true;
            }
            if (bad) {
                wrong.add("sections");
            }
        }
        if (!wrong.isEmpty()) {
            throw MemberDataRules.invalid(wrong);
        }
    }

    /** A planned round starts after the open round and overlaps no other round of the group (cancelled ones aside). */
    private void checkPlace(UUID id, LocalDate from, LocalDate to) {
        Optional<LocalDate> openFrom = db.jdbc().sql("select valid_from from round where status = 'open'")
                .query(LocalDate.class).optional();
        if (openFrom.isEmpty()) {
            throw new BusinessError("no-open-round", 409);
        }
        db.jdbc().sql("""
                select id from round where status <> 'cancelled' and id <> ? and valid_from <= ? and valid_to >= ?
                order by valid_from limit 1""")
                .params(id, to, from).query(UUID.class).optional().ifPresent(other -> {
                    throw new BusinessError("round-overlaps", 409, Map.of("roundId", other.toString()));
                });
        if (!from.isAfter(openFrom.get())) {
            throw MemberDataRules.invalid(List.of("validFrom"));
        }
    }

    private static Map<UUID, Integer> given(List<SectionCapacity> sections) {
        Map<UUID, Integer> r = new LinkedHashMap<>();
        if (sections != null) {
            sections.forEach(s -> r.put(s.sectionId(), s.capacity()));
        }
        return r;
    }

    private void setCapacities(UUID round, Map<UUID, Integer> given) {
        given.forEach((section, capacity) -> db.jdbc().sql("""
                update round_section set capacity = ? where round_id = ? and section_id = ?""")
                .params(capacity, round, section).update());
    }

    // --- Preview ---

    record Current(UUID id, String name, String surnames, LocalDate birthDate, UUID sectionId) {
    }

    record Scope(List<Current> members, List<RenewalRules.SectionAges> sections) {
    }

    /** The current members of the open round, with their section now; and the group's sections, youngest first. */
    private Scope scope(Row round) {
        List<RenewalRules.SectionAges> sections = db.jdbc().sql("""
                select id, type, name, min_age, max_age from section order by min_age, max_age, id""")
                .query((rs, n) -> new RenewalRules.SectionAges(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getInt(4), rs.getInt(5))).list();
        Timestamp now = reads.now();
        List<Current> members = db.jdbc().sql("""
                select * from (
                  select distinct on (p.id) p.id, p.name, p.surnames, p.birth_date, pe.section_id
                  from membership pe join round ro on ro.id = pe.round_id and ro.status = 'open'
                  join person p on p.id = pe.person_id and p.deleted_at is null
                  where pe.role = 'member' and pe.valid_from <= ? and (pe.valid_to is null or pe.valid_to > ?)
                  order by p.id, pe.valid_from desc) m
                order by name, surnames, id""")
                .params(now, now)
                .query((rs, n) -> new Current(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getObject(4, LocalDate.class), rs.getObject(5, UUID.class))).list();
        return new Scope(members, sections);
    }

    /** A current member of the open round placed in the new round; {@code to} is frozen once the renewal is completed. */
    record Placed(Current member, int roundAge, boolean stays, RenewalRules.SectionAges from, RenewalRules.SectionAges to,
                  String outcome) {

        boolean renews() {
            return RENEWS.equals(outcome);
        }
    }

    /** Package 10, part 2: the planned round whose renewal is open, if any (one per group at most). */
    Optional<Row> withRenewalOpen() {
        return db.jdbc().sql(COLUMNS + "where status = 'pending_setup' and renewal_opened_at is not null")
                .query(RoundsJdbc::row).optional();
    }

    Optional<Row> findRound(UUID id) {
        return find(id);
    }

    /** Members whose renewal of that round is completed, with the section frozen then. */
    private Map<UUID, UUID> frozen(UUID round, Set<UUID> members) {
        Map<UUID, UUID> r = new HashMap<>();
        db.jdbc().sql("""
                select member_id, target_section_id from renewal
                where round_id = ? and status = 'completed' and (cardinality(?::uuid[]) = 0 or member_id = any(?::uuid[]))""")
                .params(round, members.toArray(UUID[]::new), members.toArray(UUID[]::new))
                .query((rs, n) -> r.put(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class))).list();
        return r;
    }

    /** The current members of the open round, each placed in the new round, in name order. */
    List<Placed> placed(Row round) {
        return placed(round, scope(round));
    }

    private List<Placed> placed(Row round, Scope scope) {
        Map<UUID, RenewalRules.SectionAges> byId = new HashMap<>();
        scope.sections().forEach(s -> byId.put(s.id(), s));
        Set<UUID> staying = new HashSet<>(db.jdbc().sql("select member_id from round_stay where round_id = ? and stays")
                .param(round.id()).query(UUID.class).list());
        Map<UUID, UUID> frozen = frozen(round.id(), Set.of());
        int start = round.validFrom().getYear();
        List<Placed> r = new ArrayList<>();
        for (Current m : scope.members()) {
            RenewalRules.SectionAges from = byId.get(m.sectionId());
            int age = RenewalRules.roundAge(start, m.birthDate().getYear());
            boolean stays = staying.contains(m.id());
            UUID to = frozen.get(m.id());
            RenewalRules.Placement p = to != null && byId.containsKey(to) ? new RenewalRules.Placement(byId.get(to), RENEWS)
                    : RenewalRules.place(scope.sections(), from, age, stays);
            r.add(new Placed(m, age, stays, from, p.to(), p.outcome()));
        }
        return r;
    }

    private Preview preview(Row round) {
        Map<UUID, Integer> capacity = new HashMap<>();
        db.jdbc().sql("select section_id, capacity from round_section where round_id = ?").param(round.id())
                .query((rs, n) -> capacity.put(rs.getObject(1, UUID.class), (Integer) rs.getObject(2))).list();
        Scope scope = scope(round);

        List<PreviewMember> members = new ArrayList<>();
        Map<UUID, Integer> expected = new HashMap<>();
        Map<UUID, Integer> stayingIn = new HashMap<>();
        List<UUID> renewing = new ArrayList<>();
        for (Placed p : placed(round, scope)) {
            Current m = p.member();
            RenewalRules.SectionAges from = p.from();
            if (p.renews()) {
                renewing.add(m.id());
                expected.merge(p.to().id(), 1, Integer::sum);
                if (from != null && p.to().id().equals(from.id())) {
                    stayingIn.merge(from.id(), 1, Integer::sum);
                }
            }
            members.add(new PreviewMember(m.id(), m.name(), m.surnames(), p.roundAge(), section(from), section(p.to()),
                    p.stays(), p.outcome()));
        }
        List<PreviewSection> sections = new ArrayList<>();
        boolean over = false;
        for (RenewalRules.SectionAges s : scope.sections()) {
            Integer cap = capacity.get(s.id());
            int e = expected.getOrDefault(s.id(), 0);
            boolean o = cap != null && e > cap;
            over |= o;
            sections.add(new PreviewSection(section(s), cap, e, stayingIn.getOrDefault(s.id(), 0), o));
        }
        Map<UUID, List<UUID>> guardians = new HashMap<>();
        if (!renewing.isEmpty()) {
            Timestamp now = reads.now();
            db.jdbc().sql("""
                    select member_id, guardian_id from guardianship
                    where member_id = any(?) and valid_from <= ? and (valid_to is null or valid_to > ?)""")
                    .params(renewing.toArray(UUID[]::new), now, now)
                    .query((rs, n) -> guardians.computeIfAbsent(rs.getObject(1, UUID.class), x -> new ArrayList<>())
                            .add(rs.getObject(2, UUID.class))).list();
        }
        int toResolve = members.size() - renewing.size();
        return new Preview(sections, members, renewing.size(), RenewalRules.families(renewing, guardians), toResolve, over);
    }

    // --- Views ---

    static Families.Section section(RenewalRules.SectionAges s) {
        return s == null ? null : new Families.Section(s.id(), s.name(), s.type());
    }

    private static Capacity capacity(ResultSet rs, int n) throws SQLException {
        return new Capacity(new Families.Section(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)),
                (Integer) rs.getObject(4));
    }

    private Round view(Row r, boolean withPreview) {
        // The cap of the open round is still the section's (package 04); a planned or past round has its own.
        List<Capacity> capacities = OPEN.equals(r.status())
                ? db.jdbc().sql("select id, name, type, capacity from section order by min_age, max_age, id")
                        .query(RoundsJdbc::capacity).list()
                : db.jdbc().sql("""
                        select s.id, s.name, s.type, rs.capacity from round_section rs join section s on s.id = rs.section_id
                        where rs.round_id = ? order by s.min_age, s.max_age, s.id""")
                        .param(r.id()).query(RoundsJdbc::capacity).list();
        Person opener = r.renewalOpenerPersonId() == null ? null : reads.person(r.renewalOpenerPersonId())
                .map(p -> new Person(p.id(), p.name(), p.surnames())).orElse(null);
        String status = r.planned() ? PLANNED : r.status();
        return new Round(r.id(), r.name(), r.validFrom(), r.validTo(), status, r.renewalDeadline(), r.renewalOpenedAt(),
                opener, capacities, withPreview && r.planned() ? preview(r) : null);
    }
}
