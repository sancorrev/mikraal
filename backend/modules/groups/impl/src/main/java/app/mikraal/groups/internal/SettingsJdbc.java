package app.mikraal.groups.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Forbidden;
import app.mikraal.groups.api.EnrollmentSettings;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.EnrollmentManagement;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.navigation.Entry;
import java.sql.Timestamp;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Package 04. Enrollment settings of the active group: group coordinator only. */
class SettingsJdbc implements EnrollmentSettings {

    static final Entry SETTINGS = new Entry(Set.of(Relations.COORDINATOR), Set.of());

    private final ModuleDb db;
    private final Reads reads;
    private final Permissions permissions;
    private final PublicProfiles records;
    private final FamilyAppLinks links;

    SettingsJdbc(ModuleDb db, Reads reads, Permissions permissions, PublicProfiles records, FamilyAppLinks links) {
        this.db = db;
        this.reads = reads;
        this.permissions = permissions;
        this.records = records;
        this.links = links;
    }

    @Override
    public Settings view() {
        require();
        return db.tx().inGroup(() -> read(records.currentLink()));
    }

    @Override
    public Settings change(String visibility, boolean enrollmentOpen, Boolean askSchool, List<Capacity> capacities) {
        require();
        if (visibility == null || !Set.of("link_only", "searchable").contains(visibility)
                || (capacities != null && capacities.stream().anyMatch(t -> t.sectionId() == null || (t.capacity() != null && (t.capacity() < 0 || t.capacity() > 500))))) {
            throw new BusinessError("invalid-request", 400);
        }
        return db.tx().inGroup(() -> {
            UUID tenant = CurrentContext.tenantRequired();
            boolean verified = db.jdbc().sql("select verified from scout_group where id = ? for update").param(tenant).query(Boolean.class).single();
            if (!verified && ("searchable".equals(visibility) || enrollmentOpen)) {
                throw new BusinessError("group-not-verified", 409);
            }
            db.jdbc().sql("update scout_group set visibility = ?, enrollment_open = ?, ask_school = coalesce(?, ask_school) where id = ?")
                    .params(visibility, enrollmentOpen, askSchool, tenant).update();
            for (Capacity t : capacities == null ? List.<Capacity>of() : capacities) {
                if (db.jdbc().sql("update section set capacity = ? where id = ?").params(t.capacity(), t.sectionId()).update() == 0) {
                    throw Reads.notFound();
                }
            }
            records.refresh();
            return read(records.currentLink());
        });
    }

    @Override
    public Settings renewLink() {
        require();
        return db.tx().inGroup(() -> read(records.newLink()));
    }

    private Settings read(String code) {
        UUID tenant = CurrentContext.tenantRequired();
        Object[] g = db.jdbc().sql("select verified, visibility, enrollment_open, ask_school from scout_group where id = ?").param(tenant)
                .query((rs, n) -> new Object[] {rs.getBoolean(1), rs.getString(2), rs.getBoolean(3), rs.getBoolean(4)}).single();
        Timestamp created = db.jdbc().sql("select created_at from group_link where code = ?").param(code).query(Timestamp.class).single();
        Timestamp now = reads.now();
        List<EnrollmentManagement.Occupancy> sections = db.jdbc().sql("""
                select s.id, s.name, s.type, s.capacity,
                  (select count(*) from membership pe join round ro on ro.id = pe.round_id and ro.status = 'open'
                   where pe.section_id = s.id and pe.role = 'member' and pe.valid_from <= ? and (pe.valid_to is null or pe.valid_to > ?))
                from section s order by s.min_age""")
                .params(now, now)
                .query((rs, n) -> new EnrollmentManagement.Occupancy(
                        new Families.Section(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)), rs.getInt(5),
                        (Integer) rs.getObject(4))).list();
        return new Settings((Boolean) g[0], (String) g[1], (Boolean) g[2], (Boolean) g[3],
                new GroupLink(code, links.group(code), created.toInstant()), sections, records.build());
    }

    private void require() {
        UUID tenant = CurrentContext.tenantRequired();
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        permissions.require(account, Relations.COORDINATOR, FgaObject.group(tenant));
    }
}
