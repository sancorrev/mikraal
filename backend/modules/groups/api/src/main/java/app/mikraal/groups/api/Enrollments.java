package app.mikraal.groups.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Package 04. Enrollment applications as seen by the account that submits them, which does not belong to the group yet.
 * Only its own applications: neither the internal note nor anything else of the group.
 */
public interface Enrollments {

    record MemberData(String name, String surnames, LocalDate birthDate, String siblingsInGroup) {
    }

    record EnrolledGuardian(String name, String surnames, String relationship, String email, boolean isMe) {
    }

    record Contact(String name, String phone) {
    }

    record Draft(UUID id, UUID groupId, String linkCode, String forWhom, MemberData member,
                    List<EnrolledGuardian> guardians, Contact emergencyContact, String memberEmail) {
    }

    record Application(UUID id, UUID groupId, String groupName, String forWhom, String status, MemberData member,
                     String roundName, Families.Section expectedSection, List<EnrolledGuardian> guardians,
                     Contact emergencyContact, String memberEmail, String groupMessage, Instant submittedAt,
                     Instant waitlistedSince, Instant decidedAt, long version) {
    }

    List<Application> mine();

    Application mine(UUID id);

    /** Creates or replaces the draft (idempotent by id). The verified email is the applicant's. */
    Application save(Draft draft, String emailVerified);

    Application submit(UUID id);

    Application withdraw(UUID id);
}
