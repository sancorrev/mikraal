package app.mikraal.groups.api;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Package 11. What the activities module needs to know of the active group to address a notice: who receives those of a
 * section or of the board, and the names to show next to it. A query between modules: whoever calls has already decided the
 * permission, and nothing here is of another group (RLS).
 */
public interface NoticeAudiences {

    /**
     * @param membersByAccount each account that receives the section's notices (a current guardian with the
     *                         {@code notices} right, or the holder) and the members it receives them for
     * @param families         families reached: members who share a guardian are one
     * @param membersNotReached current members for whom nobody with an account receives notices
     */
    record Audience(Families.Section section, Map<UUID, Set<UUID>> membersByAccount, int families, int membersNotReached) {
    }

    /** The same for several sections, the whole group or some members. */
    record Reach(Map<UUID, Set<UUID>> membersByAccount, int families, int membersNotReached) {
    }

    /**
     * A member the current account is a guardian or the holder of; {@code isMe} in the second case.
     *
     * @param sectionId where they are today; null if they are not in any
     */
    record Mine(UUID id, String name, boolean isMe, UUID sectionId) {
    }

    record PersonName(UUID personId, String name, String surnames) {
    }

    /** Empty if the section is not of the active group. */
    Optional<Audience> ofSection(UUID sectionId);

    /** Each account once and each family once, whatever sections their members are in. */
    Reach reach(boolean allSections, Collection<UUID> sectionIds);

    /** The same, only for those members (package 12: those signed up for an activity). */
    Reach reachOf(Collection<UUID> members);

    /**
     * The members of the current context's account in the active group, whatever its rights over them: whoever calls
     * asks for the one that applies.
     */
    List<Mine> mine();

    /** The section each of those members is in today; whoever is in none is left out. */
    Map<UUID, UUID> sectionsOf(Collection<UUID> members);

    /** The person the current context's account is in the active group. */
    Optional<PersonName> me();

    Map<UUID, PersonName> people(Collection<UUID> personIds);

    Map<UUID, Families.Section> sections(Collection<UUID> sectionIds);
}
