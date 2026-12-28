package app.mikraal.groups.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Permissions.Check;
import app.mikraal.access.api.Relations;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.navigation.Entry;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Package 04. What an account sees and decides of the applications in the active group (S50): each section coordinator,
 * those of their section; the group coordination, all of them, also those without a section. The inbox and its number in
 * the kraal summary (package 09) both decide here.
 *
 * @param sections by age
 */
record EnrollmentScope(UUID account, Set<UUID> sections, boolean groupCoordinator) {

    /** Who has an inbox of applications: the same as {@link #none} says once asked. */
    static final Entry INBOX = new Entry(Set.of(Relations.COORDINATOR), Set.of(Relations.MANAGE_ENROLLMENTS));

    /** Call it before opening the group's transaction: it asks OpenFGA, in a single trip, without holding a connection. */
    static EnrollmentScope of(UUID account, ModuleDb db, Permissions permissions) {
        List<UUID> all = db.tx().readOnly(() -> db.jdbc().sql("select id from section order by min_age").query(UUID.class).list());
        Check group = new Check(Relations.COORDINATOR, FgaObject.group(CurrentContext.tenantRequired()));
        List<Check> checks = new ArrayList<>(all.stream().map(EnrollmentScope::manages).toList());
        checks.add(group);
        Set<Check> yes = permissions.allowed(account, checks);
        Set<UUID> mine = new LinkedHashSet<>();
        all.stream().filter(s -> yes.contains(manages(s))).forEach(mine::add);
        return new EnrollmentScope(account, mine, yes.contains(group));
    }

    private static Check manages(UUID section) {
        return new Check(Relations.MANAGE_ENROLLMENTS, FgaObject.section(section));
    }

    /** Whoever decides no application at all has no inbox. */
    boolean none() {
        return sections.isEmpty() && !groupCoordinator;
    }

    boolean sees(Applications.Row f) {
        // Never submitted (a draft, or a draft withdrawn by the family): the kraal does not see it.
        return f.submitted() != null
                && (f.sectionId() == null ? groupCoordinator : sections.contains(f.sectionId()));
    }
}
