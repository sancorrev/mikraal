package app.mikraal.groups.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Forbidden;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Permissions.Check;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.navigation.Entry;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Answers who gets in where ({@link Entry}) in the active group, asking OpenFGA everything in a single trip. Call it before
 * opening the group's transaction: it would hold a connection meanwhile.
 */
class Entrances {

    private final ModuleDb db;
    private final Permissions permissions;

    Entrances(ModuleDb db, Permissions permissions) {
        this.db = db;
        this.permissions = permissions;
    }

    /** Which of those are open to the account. */
    Set<Entry> open(UUID account, Collection<Entry> entries) {
        UUID group = CurrentContext.tenantRequired();
        List<UUID> sections = db.tx().readOnly(() -> db.jdbc().sql("select id from section").query(UUID.class).list());
        Set<Check> yes = permissions.allowed(account,
                entries.stream().flatMap(e -> checks(e, group, sections)).collect(Collectors.toCollection(LinkedHashSet::new)));
        return entries.stream().filter(e -> checks(e, group, sections).anyMatch(yes::contains)).collect(Collectors.toSet());
    }

    void require(UUID account, Entry entry) {
        if (open(account, List.of(entry)).isEmpty()) {
            throw new Forbidden();
        }
    }

    private static Stream<Check> checks(Entry e, UUID group, List<UUID> sections) {
        return Stream.concat(e.onGroup().stream().map(r -> new Check(r, FgaObject.group(group))),
                e.onSection().stream().flatMap(r -> sections.stream().map(s -> new Check(r, FgaObject.section(s)))));
    }
}
