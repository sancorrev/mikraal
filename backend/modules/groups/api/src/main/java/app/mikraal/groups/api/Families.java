package app.mikraal.groups.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Package 03. What a family sees and does in the active group: their children and, if they are an adult and holder of their
 * record, who can act for them. Permissions are checked here, not in the BFF.
 */
public interface Families {

    /** Rights of a guardian over a member, with their API name. */
    Set<String> RIGHTS = Set.of("view", "documents", "sign", "pay", "notices", "pickup");

    record Section(UUID id, String name, String type) {
    }

    record Child(UUID id, String name, String surnames, Section section, Set<String> myRights) {
    }

    record Guardian(UUID personId, String name, String surnames, String relationship, Set<String> rights, boolean isMe,
                 boolean holderDecides, Instant confirmedAt) {
    }

    record Details(UUID id, String name, String surnames, LocalDate birthDate, Section section, String inGroupSince,
                 boolean adult, boolean managedByHolder, Set<String> myRights, List<Guardian> guardians,
                 MemberDataChanges.Current data, long version) {
    }

    /**
     * Package 09. A person the account manages in the active group: a child (current guardian, with that guardian's
     * rights) or, if holder, the account's own person ({@code isMe}, every right).
     */
    record Managed(UUID id, String name, String surnames, boolean isMe, Set<String> rights) {
    }

    /** Package 09. The children and, if holder, the account's own person; empty without an active group. */
    List<Managed> managedPeople();

    /** The account's children in the active group (current guardian). Without "view", name and section are visible. */
    List<Child> myChildren();

    /** A child's record. 404 {@code not-found} if not the account's child; 403 {@code missing-right} without "view". */
    Details childRecord(UUID memberId);

    /** My record if I am holder in the active group; otherwise 404 {@code not-a-holder}. */
    Details myRecord();

    /** The holder sets one of their guardians' rights exactly like this. Removing takes effect before returning. */
    Details changeAuthorization(UUID guardianPersonId, Set<String> rights);
}
