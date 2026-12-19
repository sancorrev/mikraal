package app.mikraal.groups.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Package 04. The kraal web: applications of the active group, admit, waiting list, reject, block an
 * account and the "I'm already in this group" requests. Each section coordinator sees only their section's.
 */
public interface EnrollmentManagement {

    record Occupancy(Families.Section section, int taken, Integer capacity) {
    }

    record InboxItem(UUID id, String status, String forWhom, String name, String surnames, LocalDate birthDate,
                     int ageInRound, Families.Section section, Instant submittedAt, Instant waitlistedSince,
                     List<String> notices) {
    }

    record Inbox(List<Occupancy> sections, List<InboxItem> enrollments) {
    }

    record RequestedGuardian(int index, String name, String surnames, String relationship, String email,
                           boolean applicant) {
    }

    record Detail(InboxItem summary, String siblingsInGroup, List<UUID> possibleDuplicates,
                   List<RequestedGuardian> guardians, Enrollments.Contact emergencyContact, String memberEmail,
                   String familyMessage, String internalNote, UUID memberId, Instant decidedAt, long version) {
    }

    record Admission(boolean confirmOverCapacity, UUID sectionId, Map<Integer, Set<String>> rights) {
    }

    record RequestView(UUID id, String name, String surnames, LocalDate birthDate, Instant createdAt,
                         UUID matches) {
    }

    Inbox list(String status, UUID sectionId);

    Detail detail(UUID id);

    Detail admit(UUID id, Admission admission);

    Detail wait(UUID id);

    Detail reject(UUID id, String familyMessage, String internalNote);

    void blockAccount(UUID applicationId);

    List<RequestView> linkRequests();

    void handleRequest(UUID id);
}
