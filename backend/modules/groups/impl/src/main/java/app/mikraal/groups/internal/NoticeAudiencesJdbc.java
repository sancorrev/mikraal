package app.mikraal.groups.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.db.ModuleDb;
import java.sql.Timestamp;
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

/** Package 11. Who receives the notices about each member, in one place: reminders (package 10) use it too. */
class NoticeAudiencesJdbc implements NoticeAudiences {

    private final ModuleDb db;
    private final Reads reads;
    private final Accounts accounts;
    private final DocumentAccess access;

    NoticeAudiencesJdbc(ModuleDb db, Reads reads, Accounts accounts, DocumentAccess access) {
        this.db = db;
        this.reads = reads;
        this.accounts = accounts;
        this.access = access;
    }

    /**
     * Inside the group's transaction: the accounts of each member's current guardians with the {@code notices} right
     * and of their holder. A member nobody receives notices for is not in the map.
     */
    static Map<UUID, Set<UUID>> accountsOf(ModuleDb db, Reads reads, Accounts accounts, Collection<UUID> members) {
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
        return r;
    }

    @Override
    public Optional<Audience> ofSection(UUID sectionId) {
        return db.tx().inGroup(() -> Optional.ofNullable(sections(List.of(sectionId)).get(sectionId)).map(section -> {
            Reach r = reach(false, List.of(sectionId));
            return new Audience(section, r.membersByAccount(), r.families(), r.membersNotReached());
        }));
    }

    @Override
    public Reach reach(boolean allSections, Collection<UUID> sectionIds) {
        return db.tx().inGroup(() -> {
            Timestamp now = reads.now();
            List<UUID> members = db.jdbc().sql("""
                    select distinct pe.person_id from membership pe join person p on p.id = pe.person_id and p.deleted_at is null
                    where (? or pe.section_id = any(?)) and pe.role = 'member' and pe.valid_from <= ? and (pe.valid_to is null or pe.valid_to > ?)
                    order by pe.person_id""")
                    .params(allSections, sectionIds.toArray(UUID[]::new), now, now).query(UUID.class).list();
            return reach(members, now);
        });
    }

    @Override
    public Reach reachOf(Collection<UUID> members) {
        return members.isEmpty() ? new Reach(Map.of(), 0, 0)
                : db.tx().inGroup(() -> reach(members.stream().distinct().sorted().toList(), reads.now()));
    }

    private Reach reach(List<UUID> members, Timestamp now) {
        Map<UUID, Set<UUID>> accountsOf = accountsOf(db, reads, accounts, members);
        Map<UUID, Set<UUID>> byAccount = new LinkedHashMap<>();
        members.forEach(m -> accountsOf.getOrDefault(m, Set.of())
                .forEach(a -> byAccount.computeIfAbsent(a, x -> new LinkedHashSet<>()).add(m)));
        List<UUID> reached = members.stream().filter(accountsOf::containsKey).toList();
        return new Reach(byAccount, RenewalRules.families(reached, guardians(reached, now)), members.size() - reached.size());
    }

    /** In one query, and once for the whole family home: more than one area asks for it. */
    @Override
    public List<Mine> mine() {
        UUID account = DocumentAccess.account();
        UUID[] me = access.myPeople().toArray(UUID[]::new);
        return RequestMemo.of(List.of("groups.notice-members", account), () -> db.tx().readOnly(() -> {
            Timestamp now = reads.now();
            return db.jdbc().sql("""
                    select p.id, p.name, m.is_me, (
                      select pe.section_id from membership pe where pe.person_id = p.id and pe.role = 'member'
                        and pe.valid_from <= ? and (pe.valid_to is null or pe.valid_to > ?) order by pe.valid_from desc limit 1)
                    from (
                      select member_id, bool_or(is_me) as is_me from (
                        select person_id as member_id, true as is_me from holdership
                        where account_id = ? and valid_from <= ? and (valid_to is null or valid_to > ?)
                        union all
                        select member_id, false from guardianship
                        where guardian_id = any(?) and valid_from <= ? and (valid_to is null or valid_to > ?)) x
                      group by member_id) m
                    join person p on p.id = m.member_id and p.deleted_at is null order by p.name, p.id""")
                    .params(now, now, account, now, now, me, now, now)
                    .query((rs, n) -> new Mine(rs.getObject(1, UUID.class), rs.getString(2), rs.getBoolean(3), rs.getObject(4, UUID.class)))
                    .list();
        }));
    }

    @Override
    public Map<UUID, UUID> sectionsOf(Collection<UUID> members) {
        return db.tx().inGroup(() -> {
            Timestamp now = reads.now();
            Map<UUID, UUID> r = new HashMap<>();
            db.jdbc().sql("""
                    select distinct on (person_id) person_id, section_id from membership
                    where person_id = any(?) and role = 'member' and valid_from <= ? and (valid_to is null or valid_to > ?)
                    order by person_id, valid_from desc""")
                    .params(members.toArray(UUID[]::new), now, now)
                    .query((rs, n) -> r.put(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class))).list();
            return r;
        });
    }

    private Map<UUID, Set<UUID>> guardians(List<UUID> members, Timestamp now) {
        Map<UUID, Set<UUID>> r = new HashMap<>();
        db.jdbc().sql("""
                select member_id, guardian_id from guardianship
                where member_id = any(?) and valid_from <= ? and (valid_to is null or valid_to > ?)""")
                .params(members.toArray(UUID[]::new), now, now)
                .query((rs, n) -> r.computeIfAbsent(rs.getObject(1, UUID.class), x -> new HashSet<>())
                        .add(rs.getObject(2, UUID.class))).list();
        return r;
    }

    @Override
    public Optional<PersonName> me() {
        Set<UUID> me = access.myPeople();
        return people(me).values().stream().min(java.util.Comparator.comparing(PersonName::personId));
    }

    @Override
    public Map<UUID, PersonName> people(Collection<UUID> personIds) {
        Map<UUID, PersonName> r = new HashMap<>();
        db.tx().inGroup(() -> db.jdbc().sql("select id, name, surnames from person where id = any(?) and deleted_at is null")
                .param(personIds.toArray(UUID[]::new))
                .query((rs, n) -> new PersonName(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3))).list())
                .forEach(p -> r.put(p.personId(), p));
        return r;
    }

    @Override
    public Map<UUID, Families.Section> sections(Collection<UUID> sectionIds) {
        Map<UUID, Families.Section> r = new LinkedHashMap<>();
        db.tx().inGroup(() -> db.jdbc().sql("select id, name, type from section where id = any(?) order by min_age, id")
                .param(sectionIds.toArray(UUID[]::new))
                .query((rs, n) -> new Families.Section(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3))).list())
                .forEach(s -> r.put(s.id(), s));
        return r;
    }
}
