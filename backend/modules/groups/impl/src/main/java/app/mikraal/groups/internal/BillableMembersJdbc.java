package app.mikraal.groups.internal;

import app.mikraal.groups.api.BillableMembers;
import app.mikraal.groups.api.Families;
import app.mikraal.platform.db.ModuleDb;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/** Package 13. The members a payment can be asked of. */
class BillableMembersJdbc implements BillableMembers {

    private static final String TODAY = "pe.role = 'member' and pe.valid_from <= ? and (pe.valid_to is null or pe.valid_to > ?)";

    private final ModuleDb db;
    private final Reads reads;

    BillableMembersJdbc(ModuleDb db, Reads reads) {
        this.db = db;
        this.reads = reads;
    }

    @Override
    public Optional<Round> openRound() {
        return db.tx().inGroup(() -> db.jdbc().sql("select id, name, valid_from, valid_to from round where status = 'open'")
                .query((rs, n) -> new Round(rs.getObject(1, UUID.class), rs.getString(2), rs.getObject(3, LocalDate.class),
                        rs.getObject(4, LocalDate.class))).optional());
    }

    @Override
    public Map<UUID, String> roundNames(Collection<UUID> rounds) {
        Map<UUID, String> r = new HashMap<>();
        db.tx().inGroup(() -> db.jdbc().sql("select id, name from round where id = any(?)").param(rounds.toArray(UUID[]::new))
                .query((rs, n) -> r.put(rs.getObject(1, UUID.class), rs.getString(2))).list());
        return r;
    }

    @Override
    public List<Member> current() {
        return db.tx().inGroup(() -> {
            Timestamp now = reads.now();
            return db.jdbc().sql("""
                    select * from (
                      select distinct on (p.id) p.id, p.name, p.surnames, s.id as section_id, s.name as section_name, s.type
                      from membership pe join person p on p.id = pe.person_id and p.deleted_at is null
                      join section s on s.id = pe.section_id
                      where\s""" + TODAY + """
                      \sorder by p.id, pe.valid_from desc) m
                    order by m.surnames, m.name, m.id""").params(now, now)
                    .query((rs, n) -> new Member(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                            new Families.Section(rs.getObject(4, UUID.class), rs.getString(5), rs.getString(6)))).list();
        });
    }

    @Override
    public Map<UUID, Set<UUID>> siblings(Collection<UUID> members) {
        Map<UUID, Set<UUID>> r = new HashMap<>();
        db.tx().inGroup(() -> {
            Timestamp now = reads.now();
            return db.jdbc().sql("""
                    select distinct mine.member_id, other.member_id from guardianship mine
                    join guardianship other on other.guardian_id = mine.guardian_id and other.member_id <> mine.member_id
                      and other.valid_from <= ? and (other.valid_to is null or other.valid_to > ?)
                    join person p on p.id = other.member_id and p.deleted_at is null
                    where mine.member_id = any(?) and mine.valid_from <= ? and (mine.valid_to is null or mine.valid_to > ?)
                      and exists (select 1 from membership pe where pe.person_id = other.member_id and\s""" + TODAY + ")")
                    .params(now, now, members.toArray(UUID[]::new), now, now, now, now)
                    .query((rs, n) -> r.computeIfAbsent(rs.getObject(1, UUID.class), x -> new HashSet<>())
                            .add(rs.getObject(2, UUID.class))).list();
        });
        return r;
    }

    @Override
    public Set<UUID> named(String text) {
        return db.tx().inGroup(() -> new HashSet<>(db.jdbc()
                .sql("select id from person where deleted_at is null and strpos(lower(name || ' ' || surnames), lower(?)) > 0")
                .param(text).query(UUID.class).list()));
    }
}
