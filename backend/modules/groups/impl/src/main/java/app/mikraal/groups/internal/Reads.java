package app.mikraal.groups.internal;

import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.MemberDataChanges;
import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Package 03. Common reads of the groups module. Always inside a transaction with the group set: RLS shows
 * only that group, so a person from another group simply does not exist here.
 */
class Reads {

    record Person(UUID id, String name, String surnames, LocalDate birthDate, long version) {
    }

    record CurrentGuardian(UUID guardianshipId, UUID guardianId, String name, String surnames, String relationship,
                        Integer contactOrder, Set<String> rights, String origin, Instant from, UUID actor) {
    }

    private final ModuleDb db;
    private final Clock clock;

    Reads(ModuleDb db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    Timestamp now() {
        return Timestamp.from(clock.instant());
    }

    ZoneId zone() {
        return RequestMemo.of("groups.zone", () -> db.jdbc()
                .sql("select time_zone from scout_group where id = nullif(current_setting('app.tenant_id', true), '')::uuid")
                .query(String.class).optional().map(ZoneId::of).orElse(ZoneId.of("Europe/Madrid")));
    }

    LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), zone());
    }

    /** The real birth date rules, in the group's time, not the round age. */
    boolean adult(LocalDate birth) {
        return birth != null && Period.between(birth, today()).getYears() >= 18;
    }

    /**
     * Serializes, until the end of the transaction, the operations on the same identifier (a simultaneous retry
     * of the same POST, two invitations to the same person). Without this, the second would give a 500 for a duplicate
     * key instead of the idempotent response or the resend.
     */
    void block(UUID id) {
        block(id.toString());
    }

    /** Same, with a composite key (for example, member and document type). */
    void block(String key) {
        db.jdbc().sql("select pg_advisory_xact_lock(hashtextextended(?::text, 0))").param(key).query((rs, n) -> 1).list();
    }

    /** Several at once among themselves, but never together with {@link #block(String)} on the same key. */
    void blockShared(String key) {
        db.jdbc().sql("select pg_advisory_xact_lock_shared(hashtextextended(?::text, 0))").param(key).query((rs, n) -> 1).list();
    }

    Optional<Person> person(UUID id) {
        return db.jdbc().sql("""
                select id, name, surnames, birth_date, version from person where id = ? and deleted_at is null""")
                .param(id)
                .query((rs, n) -> new Person(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getObject(4, LocalDate.class), rs.getLong(5)))
                .optional();
    }

    Person personOrError(UUID id) {
        return person(id).orElseThrow(Reads::notFound);
    }

    /** Section of the current membership as a member, if any. */
    Optional<Families.Section> section(UUID member) {
        Timestamp now = now();
        return db.jdbc().sql("""
                select s.id, s.name, s.type from membership pe join section s on s.id = pe.section_id
                where pe.person_id = ? and pe.role = 'member' and pe.valid_from <= ? and (pe.valid_to is null or pe.valid_to > ?)
                order by pe.valid_from desc limit 1""")
                .params(member, now, now)
                .query((rs, n) -> new Families.Section(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)))
                .optional();
    }

    /** Package 08: the member's data that change by request, as the record has them now. */
    MemberDataChanges.MemberData memberData(UUID member) {
        return db.jdbc().sql("""
                select name, surnames, birth_date, address_line, postal_code, municipality, province, phone, school
                from person where id = ? and deleted_at is null""")
                .param(member)
                .query((rs, n) -> new MemberDataChanges.MemberData(rs.getString(1), rs.getString(2),
                        rs.getObject(3, LocalDate.class),
                        rs.getString(4) == null ? null
                                : new MemberDataChanges.Address(rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7)),
                        rs.getString(8), rs.getString(9)))
                .optional().orElseThrow(Reads::notFound);
    }

    /** Package 08: whether the group asks the families for the school. */
    boolean askSchool() {
        return db.jdbc().sql("select ask_school from scout_group where id = nullif(current_setting('app.tenant_id', true), '')::uuid")
                .query(Boolean.class).optional().orElse(false);
    }

    /**
     * Package 08: whether that birth date leaves the member outside the ages of their current section, with the round
     * age of package 04 (round start year minus birth year). Only tells: nobody is moved automatically.
     */
    boolean outsideSectionAge(UUID member, LocalDate birth) {
        if (birth == null) {
            return false;
        }
        Timestamp now = now();
        return db.jdbc().sql("""
                select extract(year from r.valid_from)::int - ?, s.min_age, s.max_age
                from membership pe join section s on s.id = pe.section_id join round r on r.id = pe.round_id
                where pe.person_id = ? and pe.role = 'member' and pe.valid_from <= ? and (pe.valid_to is null or pe.valid_to > ?)
                order by pe.valid_from desc limit 1""")
                .params(birth.getYear(), member, now, now)
                .query((rs, n) -> rs.getInt(1) < rs.getInt(2) || rs.getInt(1) > rs.getInt(3))
                .optional().orElse(false);
    }

    /** Package 08: the open data change request of a member and its fields, if any. */
    Optional<Map.Entry<UUID, Set<String>>> openDataChange(UUID member) {
        return db.jdbc().sql("select id, fields from member_data_change_request where member_id = ? and status = 'submitted'")
                .param(member)
                .query((rs, n) -> Map.entry(rs.getObject(1, UUID.class),
                        (Set<String>) new java.util.LinkedHashSet<>(List.of((String[]) rs.getArray(2).getArray()))))
                .optional();
    }

    MemberDataChanges.Current currentData(UUID member) {
        MemberDataChanges.MemberData d = memberData(member);
        Optional<Map.Entry<UUID, Set<String>>> open = openDataChange(member);
        return new MemberDataChanges.Current(d, open.map(Map.Entry::getValue).orElse(Set.of()),
                open.map(Map.Entry::getKey).orElse(null), outsideSectionAge(member, d.birthDate()));
    }

    boolean isMember(UUID person) {
        Timestamp now = now();
        return db.jdbc().sql("""
                select exists (select 1 from membership where person_id = ? and role = 'member'
                               and valid_from <= ? and (valid_to is null or valid_to > ?))""")
                .params(person, now, now).query(Boolean.class).single();
    }

    /** Name of the first round as a member: "In the group since 2022–23". */
    String inGroupSince(UUID member) {
        return db.jdbc().sql("""
                select r.name from membership pe join round r on r.id = pe.round_id
                where pe.person_id = ? and pe.role = 'member' order by pe.valid_from limit 1""")
                .param(member).query(String.class).optional().orElse(null);
    }

    List<CurrentGuardian> guardians(UUID member) {
        Timestamp now = now();
        return db.jdbc().sql("""
                select t.id, t.guardian_id, p.name, p.surnames, t.relationship, t.contact_order,
                       d.rights, d.origin, d.valid_from, d.actor_account_id
                from guardianship t join person p on p.id = t.guardian_id
                left join guardian_rights d on d.guardianship_id = t.id and d.valid_to is null
                where t.member_id = ? and t.valid_from <= ? and (t.valid_to is null or t.valid_to > ?)
                order by t.contact_order nulls last, p.name, t.id""")
                .params(member, now, now)
                .query(Reads::guardian).list();
    }

    /** Current guardianships of a guardian: member -> guardian. */
    List<UUID> membersOf(UUID guardian) {
        Timestamp now = now();
        return db.jdbc().sql("""
                select member_id from guardianship where guardian_id = ? and valid_from <= ? and (valid_to is null or valid_to > ?)
                order by member_id""")
                .params(guardian, now, now).query(UUID.class).list();
    }

    Optional<UUID> holderOf(UUID member) {
        Timestamp now = now();
        return db.jdbc().sql("""
                select account_id from holdership where person_id = ? and valid_from <= ? and (valid_to is null or valid_to > ?)""")
                .params(member, now, now).query(UUID.class).optional();
    }

    Optional<UUID> holderRecord(UUID account) {
        Timestamp now = now();
        return db.jdbc().sql("""
                select person_id from holdership where account_id = ? and valid_from <= ? and (valid_to is null or valid_to > ?)
                order by valid_from limit 1""")
                .params(account, now, now).query(UUID.class).optional();
    }

    /**
     * Someone the account acts for. {@code guardianId}: the account's person who is their current guardian, with those
     * rights; null for the account's own record, if it is its holder.
     */
    record Mine(UUID id, String name, String surnames, UUID guardianId, Set<String> rights) {
        boolean own() {
            return guardianId == null;
        }
    }

    /**
     * The account's people in the group, in one query: its own record first (still to be confirmed as holder with OpenFGA)
     * and then the members its people ({@code me}) are guardians of now, by guardian in the order of {@code me} and by
     * member. A member may come more than once. Several areas of the family home need them. It opens its own transaction, or
     * joins the current one.
     */
    List<Mine> mine(UUID account, Set<UUID> me) {
        List<UUID> order = List.copyOf(me);
        return RequestMemo.of(List.of("groups.mine", account, me), () -> db.tx().readOnly(() -> {
            Timestamp now = now();
            return db.jdbc().sql("""
                    select p.id, p.name, p.surnames, x.guardian_id, d.rights from (
                      (select person_id, null::uuid as guardian_id, null::uuid as guardianship_id from holdership
                       where account_id = ? and valid_from <= ? and (valid_to is null or valid_to > ?) order by valid_from limit 1)
                      union all
                      select member_id, guardian_id, id from guardianship
                      where guardian_id = any(?) and valid_from <= ? and (valid_to is null or valid_to > ?)) x
                    join person p on p.id = x.person_id and p.deleted_at is null
                    left join guardian_rights d on d.guardianship_id = x.guardianship_id and d.valid_to is null
                    order by x.guardian_id is not null, array_position(?::uuid[], x.guardian_id), p.id""")
                    .params(account, now, now, order.toArray(UUID[]::new), now, now, order.toArray(UUID[]::new))
                    .query((rs, n) -> new Mine(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                            rs.getObject(4, UUID.class), rights(rs.getArray(5)))).list();
        }));
    }

    /**
     * Whether something of the account's own (its record or its children's) is sent and not reviewed. A single query, for
     * the home: nearly always there is nothing, and then who they are and what the account can do need not be looked at.
     * It opens its own transaction, or joins the current one. One query per kind: if one cannot be read, the other can.
     */
    boolean anySent(SentRequests in, UUID account, Set<UUID> me) {
        return RequestMemo.of(List.of("groups.any-sent", in, account, me), () -> db.tx().readOnly(() -> {
            Timestamp now = now();
            return db.jdbc().sql("""
                    select exists (select 1 from %s r where r.status = 'submitted' and (
                      r.member_id in (select g.member_id from guardianship g where g.guardian_id = any(?) and g.valid_from <= ?
                        and (g.valid_to is null or g.valid_to > ?))
                      or r.member_id in (select h.person_id from holdership h where h.account_id = ? and h.valid_from <= ?
                        and (h.valid_to is null or h.valid_to > ?))))""".formatted(in.table))
                    .params(me.toArray(UUID[]::new), now, now, account, now, now).query(Boolean.class).single();
        }));
    }

    enum SentRequests {
        HEALTH("health_change_request"), DATA("member_data_change_request");

        private final String table;

        SentRequests(String table) {
            this.table = table;
        }
    }

    private static CurrentGuardian guardian(ResultSet rs, int n) throws SQLException {
        Timestamp from = rs.getTimestamp(9);
        return new CurrentGuardian(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4),
                rs.getString(5), (Integer) rs.getObject(6), rights(rs.getArray(7)), rs.getString(8),
                from == null ? null : from.toInstant(), rs.getObject(10, UUID.class));
    }

    static Set<String> rights(Array a) throws SQLException {
        if (a == null) {
            return Set.of();
        }
        return sort(Arrays.asList((String[]) a.getArray()));
    }

    /** In API order, so that responses are stable. */
    static Set<String> sort(java.util.Collection<String> rights) {
        List<String> order = List.of("view", "documents", "sign", "pay", "notices", "pickup");
        return order.stream().filter(rights::contains).collect(Collectors.toCollection(LinkedHashSet::new));
    }

    static Set<String> validate(java.util.Collection<String> rights) {
        if (rights == null || !Families.RIGHTS.containsAll(rights)) {
            throw new BusinessError("invalid-request", 400);
        }
        return sort(rights);
    }

    static BusinessError notFound() {
        return new BusinessError("not-found", 404);
    }

    static List<String> list(Set<String> s) {
        return new ArrayList<>(s);
    }
}
