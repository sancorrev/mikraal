package app.mikraal.activities.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Forbidden;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.navigation.Entry;
import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Package 12. Which activities a person of the kraal sees and which ones they manage, by the rights they have when they
 * ask. Always before opening the transaction (S187).
 */
class ActivityWorkers {

    /** Who opens the list: whoever sees the activities of the group or of some section. */
    static final Entry LIST = new Entry(Set.of(Relations.VIEW_ACTIVITIES), Set.of(Relations.VIEW_ACTIVITIES));

    /** The sections, of the active group. An activity for several is only managed by whoever manages every one of them. */
    record Worker(UUID account, boolean seesEverything, Set<UUID> seen, boolean managesEverything, Map<UUID, Families.Section> managed) {
        boolean manages(boolean allSections, Collection<UUID> sections) {
            return managesEverything || (!allSections && !sections.isEmpty() && managed.keySet().containsAll(sections));
        }

        boolean managesAny() {
            return managesEverything || !managed.isEmpty();
        }

        boolean manages(ActivityData.Row a) {
            return manages(a.content().allSections(), a.content().sectionIds());
        }

        boolean sees(ActivityData.Row a) {
            return manages(a) || (a.publishedAt() != null
                    && (seesEverything || a.content().allSections() || !Collections.disjoint(seen, a.content().sectionIds())));
        }
    }

    private final NoticeAudiences groups;
    private final Permissions permissions;

    ActivityWorkers(NoticeAudiences groups, Permissions permissions) {
        this.groups = groups;
        this.permissions = permissions;
    }

    /** 403 for whoever sees none. */
    Worker me() {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        FgaObject group = FgaObject.group(CurrentContext.tenantRequired());
        Permissions.Check sees = new Permissions.Check(Relations.VIEW_ACTIVITIES, group);
        Permissions.Check manages = new Permissions.Check(Relations.MANAGE_ACTIVITIES, group);
        Set<Permissions.Check> yes = permissions.allowed(account, List.of(sees, manages));
        Set<UUID> seen = yes.contains(sees) ? Set.of() : sections(account, Relations.VIEW_ACTIVITIES).keySet();
        if (!yes.contains(sees) && seen.isEmpty()) {
            throw new Forbidden();
        }
        return new Worker(account, yes.contains(sees), seen, yes.contains(manages), sections(account, Relations.MANAGE_ACTIVITIES));
    }

    /** Only those of the active group: the account may have a position in another. */
    private Map<UUID, Families.Section> sections(UUID account, String relation) {
        return groups.sections(permissions.objectsWith(account, relation, "section"));
    }
}
