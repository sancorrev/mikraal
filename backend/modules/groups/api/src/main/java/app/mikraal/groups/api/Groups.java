package app.mikraal.groups.api;

import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Public queries on the groups. */
public interface Groups {

    List<UUID> ids();

    /**
     * What a person is in their group.
     *
     * @param family current guardian of some member, or adult member with a current membership
     * @param kraal  with some current position
     */
    record LinkSummary(UUID groupId, String groupName, boolean family, boolean kraal) {
    }

    /**
     * Summary of a person of a group with whom the current context's account has a current link; if not,
     * {@code NotLinkedToGroup}. It works in that group even if it is not the active one: it serves to offer
     * the contexts before choosing one.
     */
    LinkSummary linkSummary(UUID tenantId, UUID personId);

    /** Package 09. The group's name, for the header of the family app. */
    Optional<String> name(UUID groupId);

    /** The group's time zone (there are groups in the Canary Islands). */
    Optional<ZoneId> timeZone(UUID groupId);
}
