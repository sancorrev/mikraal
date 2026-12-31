package app.mikraal.access.api;

/**
 * Package 14. Deleting one's account: from that moment nobody signs in with it, and everything it kept in each module goes.
 * What a group holds about a member stays: that is asked of the group.
 */
public interface AccountDeletion {

    /** The account of the context. Needs to have just signed in. */
    void deleteMine();

    /** Goes on with those that stopped halfway. Returns how many it finished. */
    int resume();
}
