package app.mikraal.groups.api;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Package 11. What the activities module needs to know of the active group to address a notice: who receives those of a
 * section, and the names to show next to it. A query between modules: whoever calls has already decided the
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

    record PersonName(UUID personId, String name, String surnames) {
    }

    /** Empty if the section is not of the active group. */
    Optional<Audience> ofSection(UUID sectionId);

    /** The person the current context's account is in the active group. */
    Optional<PersonName> me();

    Map<UUID, PersonName> people(Collection<UUID> personIds);

    Map<UUID, Families.Section> sections(Collection<UUID> sectionIds);
}
