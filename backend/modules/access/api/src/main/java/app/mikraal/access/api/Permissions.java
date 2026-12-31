package app.mikraal.access.api;

import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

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

    /** One question among several asked at once. */
    record Check(String relation, FgaObject object) {
    }

    /** Which of those the account can do: the same answers as {@link #can} one by one, in a single trip. */
    Set<Check> allowed(UUID accountId, Collection<Check> checks);

    /** Those members, and only those, on which the account has the relation. */
    default Set<UUID> membersWith(UUID accountId, String relation, Collection<UUID> members) {
        Set<Check> yes = allowed(accountId, members.stream().map(m -> new Check(relation, FgaObject.member(m))).toList());
        return members.stream().filter(m -> yes.contains(new Check(relation, FgaObject.member(m)))).collect(Collectors.toSet());
    }

    /** Ids of the objects of the type on which the account has the relation. */
    List<UUID> objectsWith(UUID accountId, String relation, String type);

    void grant(Collection<Tuple> tuples);

    void withdraw(Collection<Tuple> tuples);

    /** Package 14: everything the account could do, everywhere. */
    void forgetAccount(UUID accountId);

    /** Package 14: everything anybody could do on that object. */
    void forget(FgaObject object);
}
