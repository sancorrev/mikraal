package app.mikraal.groups.api;

import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

/**
 * Package 01, kraal web. Where the current account works, with its active group: what the frame of the web needs before
 * any screen.
 */
public interface KraalWorkspace {

    /** @param section only for the positions of a section */
    record Role(String role, Families.Section section) {
    }

    record OpenRound(UUID id, String name) {
    }

    /**
     * @param openRound    null if none is open
     * @param roles        the account's current positions, those of the whole group first
     * @param destinations what it can open of the menu, in its order; empty if nothing
     */
    record Workspace(UUID groupId, String groupName, ZoneId timeZone, OpenRound openRound, List<Role> roles,
                     List<String> destinations) {
    }

    /** {@code NotLinkedToGroup} if the account has no current position in the active group. */
    Workspace current();
}
