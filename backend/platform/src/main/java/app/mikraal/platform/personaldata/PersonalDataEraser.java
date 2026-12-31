package app.mikraal.platform.personaldata;

import java.util.Set;
import java.util.UUID;

/**
 * Package 14. How a module deletes what it holds about somebody. Each step runs once and is noted, but it can be repeated
 * if the process stopped halfway: every method has to give the same result the second time. What the retention says is
 * kept stays, without anything that names the person.
 */
public interface PersonalDataEraser {

    String module();

    /** The last one is whoever holds the person's identity: the others may still need to look at it. */
    default boolean last() {
        return false;
    }

    /**
     * A former member whose data the group agreed to delete. In the context of the system and their group.
     *
     * @param others guardians who were in the group only because of them
     */
    void eraseMember(UUID memberId, Set<UUID> others);

    /** What an account kept in the group of the context, when the person deletes the account. The members' records stay. */
    void eraseAccountInGroup(UUID accountId, Set<UUID> people);

    /** What an account kept outside any group. In the context of that account, without a group. */
    default void eraseAccount(UUID accountId) {
    }

    /** Groups where the account left something without being linked to them. */
    default Set<UUID> groupsOf(UUID accountId) {
        return Set.of();
    }
}
