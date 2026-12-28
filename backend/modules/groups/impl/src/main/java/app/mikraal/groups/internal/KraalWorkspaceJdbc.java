package app.mikraal.groups.internal;

import app.mikraal.access.api.NotLinkedToGroup;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.KraalWorkspace;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.navigation.Destination;
import app.mikraal.platform.navigation.Entry;
import java.sql.Timestamp;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * {@link KraalWorkspace}. The positions are only told, never used to decide: which destinations are open is asked with the
 * entry each area declares.
 */
class KraalWorkspaceJdbc implements KraalWorkspace {

    /** The names of the API for the positions, those of the whole group first. */
    private static final Map<String, String> ROLES = Map.of("group-coordinator", "group_coordinator", "secretary", "secretary",
            "treasurer", "treasurer", "section-coordinator", "section_coordinator", "scouter", "scouter");

    private record Place(String name, ZoneId zone, OpenRound round, List<Role> roles) {
    }

    private final ModuleDb db;
    private final Reads reads;
    private final DocumentAccess access;
    private final Entrances entrances;
    private final List<Destination> destinations;

    KraalWorkspaceJdbc(ModuleDb db, Reads reads, DocumentAccess access, Entrances entrances, List<Destination> destinations) {
        this.db = db;
        this.reads = reads;
        this.access = access;
        this.entrances = entrances;
        this.destinations = destinations.stream()
                .sorted(Comparator.comparingInt(Destination::order).thenComparing(Destination::key)).toList();
    }

    @Override
    public Workspace current() {
        UUID account = DocumentAccess.account();
        UUID group = CurrentContext.tenantRequired();
        Set<UUID> me = access.myPeople();
        Place p = db.tx().readOnly(() -> place(group, me));
        if (p.roles().isEmpty()) {
            throw new NotLinkedToGroup();
        }
        Set<Entry> open = entrances.open(account, destinations.stream().map(Destination::entry).toList());
        return new Workspace(group, p.name(), p.zone(), p.round(), p.roles(),
                destinations.stream().filter(d -> open.contains(d.entry())).map(Destination::key).distinct().toList());
    }

    private Place place(UUID group, Set<UUID> me) {
        Timestamp now = reads.now();
        List<Role> roles = db.jdbc().sql("""
                select o.type, s.id, s.name, s.type from position o left join section s on s.id = o.section_id
                where o.person_id = any(?) and o.valid_from <= ? and (o.valid_to is null or o.valid_to > ?)
                order by array_position(array['group-coordinator', 'secretary', 'treasurer'], o.type), s.min_age, o.type desc, o.id""")
                .params(me.toArray(UUID[]::new), now, now)
                .query((rs, n) -> new Role(ROLES.get(rs.getString(1)), rs.getObject(2) == null ? null
                        : new Families.Section(rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4)))).list()
                .stream().distinct().toList();
        OpenRound round = db.jdbc().sql("select id, name from round where status = 'open'")
                .query((rs, n) -> new OpenRound(rs.getObject(1, UUID.class), rs.getString(2))).optional().orElse(null);
        return db.jdbc().sql("select name, time_zone from scout_group where id = ?").param(group)
                .query((rs, n) -> new Place(rs.getString(1), ZoneId.of(rs.getString(2)), round, roles)).single();
    }
}
