package app.mikraal.groups.api;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Package 13. What the treasury module needs to know of the active group's members to ask them for a payment: who they are,
 * where, during which round, and who their siblings are. A query between modules: whoever calls has already decided the
 * permission, and nothing here is of another group (RLS).
 */
public interface BillableMembers {

    record Member(UUID id, String name, String surnames, Families.Section section) {
    }

    record Round(UUID id, String name, LocalDate from, LocalDate to) {
    }

    Optional<Round> openRound();

    Map<UUID, String> roundNames(Collection<UUID> rounds);

    /** Those in some section today, by surnames. */
    List<Member> current();

    /**
     * For each of those, the other members of today with whom it shares a guardian. Whoever has none is left out. A brother of
     * a brother only counts if they share a guardian too.
     */
    Map<UUID, Set<UUID>> siblings(Collection<UUID> members);

    /** Whoever has that in their name, also if they are no longer in any section: they may have something paid. */
    Set<UUID> named(String text);
}
