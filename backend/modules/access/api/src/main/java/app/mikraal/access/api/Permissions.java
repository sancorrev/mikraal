package app.mikraal.access.api;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Single permission decision point (OpenFGA behind it). No module decides with role {@code if}s: it asks
 * here. Permissions are checked in the module, not only in the BFF.
 */
public interface Permissions {

    boolean can(UUID accountId, String relation, FgaObject object);

    /** Throws {@link Forbidden} if the account lacks the relation. */
    default void require(UUID accountId, String relation, FgaObject object) {
        if (accountId == null || !can(accountId, relation, object)) {
            throw new Forbidden();
        }
    }

    /** Ids of the objects of the type on which the account has the relation. */
    List<UUID> objectsWith(UUID accountId, String relation, String type);

    void grant(Collection<Tuple> tuples);

    void withdraw(Collection<Tuple> tuples);
}
