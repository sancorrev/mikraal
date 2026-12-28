package app.mikraal.groups.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.platform.pending.PendingProvider;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Package 09. The people an account acts for in the active group, for the pending providers: its children (current
 * guardian) and, if holder, its own person. Each decision on what the account can do goes to {@link Permissions}
 * (OpenFGA), once per member and relation.
 */
final class PendingScope {

    private final UUID account;
    private final Permissions permissions;
    private final Map<UUID, PendingProvider.Member> people;
    private final Map<String, Boolean> cache = new HashMap<>();

    private PendingScope(UUID account, Permissions permissions, Map<UUID, PendingProvider.Member> people) {
        this.account = account;
        this.permissions = permissions;
        this.people = people;
    }

    /** Inside the group's transaction. {@code me}: the account's people in the group ({@link DocumentAccess#myPeople}). */
    static PendingScope of(UUID account, Set<UUID> me, Reads reads, Permissions permissions) {
        Map<UUID, PendingProvider.Member> people = new LinkedHashMap<>();
        reads.holderRecord(account).flatMap(reads::person)
                .filter(p -> permissions.can(account, Relations.HOLDER, FgaObject.member(p.id())))
                .ifPresent(p -> people.put(p.id(), new PendingProvider.Member(p.id(), p.name(), true)));
        for (UUID person : me) {
            for (UUID member : reads.membersOf(person)) {
                if (!people.containsKey(member)) {
                    reads.person(member).ifPresent(p -> people.put(p.id(), new PendingProvider.Member(p.id(), p.name(), false)));
                }
            }
        }
        return new PendingScope(account, permissions, people);
    }

    Map<UUID, PendingProvider.Member> people() {
        return people;
    }

    /** Asks for those relations over everyone in a single trip, for a provider that will need nearly all of them. */
    PendingScope asking(String... relations) {
        List<Permissions.Check> checks = new ArrayList<>();
        for (UUID member : people.keySet()) {
            for (String relation : relations) {
                checks.add(new Permissions.Check(relation, FgaObject.member(member)));
            }
        }
        Set<Permissions.Check> yes = permissions.allowed(account, checks);
        checks.forEach(c -> cache.put(c.object().id() + "/" + c.relation(), yes.contains(c)));
        return this;
    }

    boolean can(UUID member, String relation) {
        return cache.computeIfAbsent(member + "/" + relation, k -> permissions.can(account, relation, FgaObject.member(member)));
    }

    /** The right that lets the account see the member's documents and requests: view, else documents; null if none. */
    String seeRight(UUID member) {
        if (can(member, Relations.CAN_VIEW)) {
            return PendingProvider.VIEW;
        }
        return can(member, Relations.CAN_SUBMIT_DOCUMENTS) ? PendingProvider.DOCUMENTS : null;
    }
}
