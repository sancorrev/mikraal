package app.mikraal.groups.internal;

import java.util.Set;
import java.util.UUID;

/**
 * Package 09. What an area of the family home looks at first, nearly always to find that there is nothing to do.
 * {@link HomeReads} does all of them in one transaction, so that each area does not wait for a connection of its own.
 *
 * <p>A new area implements it next to its {@code PendingProvider}, with a read that remembers itself in
 * {@code RequestMemo}, and declares its bean with its own class. Nothing else has to change. An area with no such read
 * does not implement it.
 */
interface HomeFirstRead {

    /**
     * Inside the group's read-only transaction, shared with the other areas: never ask for permissions here (OpenFGA),
     * which would hold the connection.
     *
     * @param me the account's people in the group ({@link DocumentAccess#myPeople})
     */
    void firstRead(UUID account, Set<UUID> me);
}
