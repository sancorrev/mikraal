package app.mikraal.groups.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Rounds;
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
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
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
    private final PublicProfiles profiles;

    RoundsJdbc(ModuleDb db, Outbox outbox, Reads reads, DocumentAccess access, Permissions permissions,
               PublicProfiles profiles) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.access = access;
        this.permissions = permissions;
        this.profiles = profiles;
    }

    record Row(UUID id, String name, LocalDate validFrom, LocalDate validTo, String status, LocalDate renewalDeadline,
               Instant renewalOpenedAt, UUID renewalOpenerPersonId, long version) {

        boolean planned() {
            return PENDING_SETUP.equals(status);
        }

        boolean renewalOpen() {
            return renewalOpenedAt != null;
        }
    }

    private static final String COLUMNS = """
            select id, name, valid_from, valid_to, status, renewal_deadline, renewal_opened_at, renewal_opener_person_id, version
            from round\s""";

    private static Row row(ResultSet rs, int n) throws SQLException {
        Timestamp opened = rs.getTimestamp(7);
        return new Row(rs.getObject(1, UUID.class), rs.getString(2), rs.getObject(3, LocalDate.class),
                rs.getObject(4, LocalDate.class), rs.getString(5), rs.getObject(6, LocalDate.class),
                opened == null ? null : opened.toInstant(), rs.getObject(8, UUID.class), rs.getLong(9));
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
        reads.block(lockKey());
    }

    /** Completing a renewal and handling a withdrawal share it: they never run while the round turns over. */
    static String lockKey() {
        return "rounds/" + CurrentContext.tenantRequired();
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
            if (c.version() == null) {
                throw MemberDataRules.invalid(List.of("version"));
            }
            validate(c.name(), c.validFrom(), c.validTo(), c.renewalDeadline(), c.sections());
            if (c.version() != r.version()) {
                if (isSaved(r, c)) {
                    return view(r, true);
                }
                throw changed(r);
            }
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
            Current member = scope.members().stream().filter(m -> m.id().equals(memberId)).findFirst()
                    .orElseThrow(Reads::notFound);
            if (member.lastDay() != null) {
                throw withdrawn(memberId);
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
    public Round openRenewal(UUID roundId, Long version, boolean acceptOverCapacity) {
        UUID account = requireManage();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            serialize();
            Row r = planned(roundId);
            if (r.renewalOpen()) {
                return view(r, true);
            }
            if (version != null && version != r.version()) {
                throw changed(r);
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

    @Override
    public Round extendRenewal(UUID roundId, LocalDate deadline) {
        requireManage();
        return db.tx().inGroup(() -> {
            serialize();
            Row r = find(roundId).orElseThrow(Reads::notFound);
            requireRenewalOpen(r);
            if (deadline == null || deadline.isBefore(r.renewalDeadline())
                    || (!deadline.equals(r.renewalDeadline()) && (deadline.isBefore(reads.today()) || deadline.isAfter(r.validTo())))) {
                throw MemberDataRules.invalid(List.of("renewalDeadline"));
            }
            if (!deadline.equals(r.renewalDeadline())) {
                db.jdbc().sql("update round set renewal_deadline = ?, version = version + 1 where id = ?").params(deadline, roundId)
                        .update();
            }
            return view(find(roundId).orElseThrow(), true);
        });
    }

    /** The renewal the families see now is this round's; otherwise 409. */
    void requireRenewalOpen(Row r) {
        if (withRenewalOpen().filter(x -> x.id().equals(r.id())).isEmpty()) {
            throw new BusinessError("renewal-not-open", 409);
        }
    }

    // --- Turnover ---

    /**
     * Inside the group's transaction, by the module's task: from the first day of the planned round whose renewal was
     * opened, the open round is closed and the planned one takes its place, with its caps. The members who completed
     * their renewal already have their membership; the event moves the permissions to their new section. Whoever did
     * not finish keeps the membership of the closed round, and nobody loses anything without a person deciding it:
     * the family can go on, or the secretary handles the withdrawal. Returns false when there is nothing to do.
     */
    boolean turnOver() {
        if (toStart().isEmpty()) {
            return false;
        }
        serialize();
        Optional<Row> found = toStart();
        if (found.isEmpty()) {
            return false;
        }
        Row r = found.get();
        Timestamp now = reads.now();
        db.jdbc().sql("select id from round where status = 'open'").query(UUID.class).optional().ifPresent(open -> {
            // The closed round keeps the caps it ended with.
            db.jdbc().sql("""
                    insert into round_section (tenant_id, round_id, section_id, capacity)
                    select tenant_id, ?, id, capacity from section
                    on conflict (tenant_id, round_id, section_id) do update set capacity = excluded.capacity""")
                    .param(open).update();
            db.jdbc().sql("update round set status = 'closed', version = version + 1 where id = ?").param(open).update();
        });
        db.jdbc().sql("update round set status = 'open', started_at = ?, version = version + 1 where id = ?").params(now, r.id())
                .update();
        db.jdbc().sql("""
                update section s set capacity = rs.capacity from round_section rs
                where rs.round_id = ? and rs.section_id = s.id""").param(r.id()).update();
        profiles.refresh();
        db.jdbc().sql("""
                select n.person_id, n.section_id, (
                  select o.section_id from membership o
                  where o.person_id = n.person_id and o.role = 'member' and o.id <> n.id and o.valid_from < n.valid_from
                  order by o.valid_from desc limit 1)
                from membership n
                where n.round_id = ? and n.role = 'member' and n.valid_from <= ? and (n.valid_to is null or n.valid_to > ?)
                order by n.person_id""")
                .params(r.id(), now, now)
                .query((rs, n) -> new UUID[] {rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class)})
                .list().forEach(m -> sectionChanged(r.id(), m[0], m[2], m[1]));
        return true;
    }

    private Optional<Row> toStart() {
        return db.jdbc().sql(COLUMNS + """
                where status = 'pending_setup' and renewal_opened_at is not null and valid_from <= ?""")
                .param(reads.today()).query(RoundsJdbc::row).optional();
    }

    /** The permissions follow the section the member is in now; nothing to do when it is the same one. */
    void sectionChanged(UUID round, UUID member, UUID from, UUID to) {
        if (from != null && !from.equals(to)) {
            outbox.publish(Event.of("groups.member-section-changed.v1", Map.of("memberId", member.toString(),
                    "sectionId", to.toString(), "previousSectionId", from.toString(), "roundId", round.toString())));
        }
    }

    static BusinessError withdrawn(UUID member) {
        return new BusinessError("member-withdrawn", 409, Map.of("memberId", member.toString()));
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

    /** What is sent is what the round already has: the same change again, after losing the answer. */
    private boolean isSaved(Row r, RoundChange c) {
        Map<UUID, Integer> now = capacitiesOf(r.id());
        return c.name().strip().equals(r.name()) && c.validFrom().equals(r.validFrom()) && c.validTo().equals(r.validTo())
                && c.renewalDeadline().equals(r.renewalDeadline())
                && given(c.sections()).entrySet().stream().allMatch(e -> Objects.equals(now.get(e.getKey()), e.getValue()));
    }

    private Map<UUID, Integer> capacitiesOf(UUID round) {
        Map<UUID, Integer> capacity = new HashMap<>();
        db.jdbc().sql("select section_id, capacity from round_section where round_id = ?").param(round)
                .query((rs, n) -> capacity.put(rs.getObject(1, UUID.class), (Integer) rs.getObject(2))).list();
        return capacity;
    }

    private static BusinessError changed(Row r) {
        return new BusinessError("round-changed", 409, Map.of("version", r.version()));
    }

    // --- Preview ---

    /** @param lastDay their last day in the group, if their withdrawal was handled */
    record Current(UUID id, String name, String surnames, LocalDate birthDate, UUID sectionId, LocalDate lastDay) {
    }

    record Scope(List<Current> members, List<RenewalRules.SectionAges> sections) {
    }

    /**
     * The members who come from an earlier round, with their section in it; and the group's sections, youngest first.
     * Before the round starts they are the current members of the open round. Once its renewal opened, whoever renewed
     * or was withdrawn meanwhile (also with an earlier last day) is still listed: it is the same renewal after the
     * round starts. So is whoever stayed in a closed round without finishing theirs. Whoever joins the new round
     * itself has nothing to renew.
     */
    private Scope scope(Row round) {
        return scope(round, Set.of());
    }

    /** Those members, or everyone if none is given. Two texts, so that asking for a few uses the index. */
    private static String among(String column, Set<UUID> members) {
        return members.isEmpty() ? "cardinality(?::uuid[]) = 0" : column + " = any(?::uuid[])";
    }

    /** Only those members, if any is given: a family's requests do not go through the whole group. */
    private Scope scope(Row round, Set<UUID> only) {
        List<RenewalRules.SectionAges> sections = db.jdbc().sql("""
                select id, type, name, min_age, max_age from section order by min_age, max_age, id""")
                .query((rs, n) -> new RenewalRules.SectionAges(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getInt(4), rs.getInt(5))).list();
        Timestamp now = reads.now();
        Timestamp since = round.renewalOpen() ? Timestamp.from(round.renewalOpenedAt()) : now;
        List<Current> members = db.jdbc().sql("""
                select * from (
                  select distinct on (p.id) p.id, p.name, p.surnames, p.birth_date, pe.section_id, w.last_day
                  from membership pe
                  join round ro on ro.id = pe.round_id and ro.status in ('open', 'closed') and ro.valid_from < ?
                  join person p on p.id = pe.person_id and p.deleted_at is null
                  left join withdrawal w on w.membership_id = pe.id
                  where pe.role = 'member' and pe.valid_from <= ? and %s
                    and (pe.valid_to is null or pe.valid_to > ? or w.registered_at >= ? or exists (
                      select 1 from renewal re where re.round_id = ? and re.member_id = p.id and re.status = 'completed'))
                  order by p.id, pe.valid_from desc) m
                order by name, surnames, id""".formatted(among("pe.person_id", only)))
                .params(round.validFrom(), now, only.toArray(UUID[]::new), since, since, round.id())
                .query((rs, n) -> new Current(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getObject(4, LocalDate.class), rs.getObject(5, UUID.class), rs.getObject(6, LocalDate.class))).list();
        return new Scope(members, sections);
    }

    /** A member who may renew, placed in the new round; {@code to} is frozen once the renewal is completed. */
    record Placed(Current member, int roundAge, boolean stays, RenewalRules.SectionAges from, RenewalRules.SectionAges to,
                  String outcome) {

        boolean renews() {
            return RENEWS.equals(outcome);
        }

        boolean withdrawn() {
            return member.lastDay() != null;
        }
    }

    /**
     * The round being renewed, if any: the planned one whose renewal is open (one per group at most) or, until the
     * next renewal opens, the open round it became, for the families that did not finish.
     */
    Optional<Row> withRenewalOpen() {
        return db.jdbc().sql(COLUMNS + """
                where renewal_opened_at is not null and status in ('pending_setup', 'open')
                order by status = 'pending_setup' desc limit 1""")
                .query(RoundsJdbc::row).optional();
    }

    /** The same while families can still answer. For the home: it opens its own transaction, or joins the current one. */
    Optional<Row> renewalToAnswer() {
        return RequestMemo.of("groups.renewal-to-answer", () -> db.tx().readOnly(() -> withRenewalOpen()
                .filter(r -> !reads.today().isAfter(r.renewalDeadline()))));
    }

    Optional<Row> findRound(UUID id) {
        return find(id);
    }

    /** Members whose renewal of that round is completed, with the section frozen then. */
    private Map<UUID, UUID> frozen(UUID round, Set<UUID> members) {
        Map<UUID, UUID> r = new HashMap<>();
        db.jdbc().sql("""
                select member_id, target_section_id from renewal
                where round_id = ? and status = 'completed' and %s""".formatted(among("member_id", members)))
                .params(round, members.toArray(UUID[]::new))
                .query((rs, n) -> r.put(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class))).list();
        return r;
    }

    /** The members who may renew, each placed in the new round, in name order. */
    List<Placed> placed(Row round) {
        return placed(round, scope(round));
    }

    /** The same, only for those members (none if empty). */
    List<Placed> placed(Row round, Set<UUID> only) {
        return only.isEmpty() ? List.of() : placed(round, scope(round, only));
    }

    private List<Placed> placed(Row round, Scope scope) {
        Map<UUID, RenewalRules.SectionAges> byId = new HashMap<>();
        scope.sections().forEach(s -> byId.put(s.id(), s));
        Set<UUID> staying = new HashSet<>(db.jdbc().sql("select member_id from round_stay where round_id = ? and stays")
                .param(round.id()).query(UUID.class).list());
        Map<UUID, UUID> frozen = frozen(round.id(), scope.members().stream().map(Current::id).collect(java.util.stream.Collectors.toSet()));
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
        Map<UUID, Integer> capacity = capacitiesOf(round.id());
        Scope scope = scope(round);

        List<PreviewMember> members = new ArrayList<>();
        Map<UUID, Integer> expected = new HashMap<>();
        Map<UUID, Integer> stayingIn = new HashMap<>();
        List<UUID> renewing = new ArrayList<>();
        for (Placed p : placed(round, scope)) {
            if (p.withdrawn()) {
                continue; // Leaving the group: they take no place and there is nothing to decide about them.
            }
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
        return new Round(r.id(), r.version(), r.name(), r.validFrom(), r.validTo(), status, r.renewalDeadline(), r.renewalOpenedAt(),
                opener, capacities, withPreview && r.planned() ? preview(r) : null);
    }
}
