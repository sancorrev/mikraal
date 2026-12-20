package app.mikraal.app.bff.family;

import app.mikraal.access.api.EmailNotVerified;
import app.mikraal.groups.api.Enrollments;
import app.mikraal.groups.api.Families;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 04. The account's own enrollment applications, in any group. Family API types of its own: no internal
 * note, no notices for the kraal, no rights. The applicant's verified email comes from the validated token, never
 * from the body. The rules and the state machine live in the groups module.
 */
@RestController
class EnrollmentsController {

    record Group(UUID id, String name) {
    }

    record Section(UUID id, String name, String type) {
    }

    record MemberData(String name, String surnames, LocalDate birthDate, String siblingsInGroup) {
    }

    record Guardian(String name, String surnames, String relationship, String email, boolean isMe) {
    }

    record EmergencyContact(String name, String phone) {
    }

    record EnrollmentDraft(UUID id, UUID groupId, String linkCode, String forWhom, MemberData member,
                           List<Guardian> guardians, EmergencyContact emergencyContact, String memberEmail) {
    }

    record Enrollment(UUID id, Group group, String forWhom, String status, MemberData member, String roundName,
                      Section expectedSection, List<Guardian> guardians, EmergencyContact emergencyContact,
                      String memberEmail, String groupMessage, Instant submittedAt, Instant waitlistedSince,
                      Instant decidedAt, long version) {
    }

    record MyEnrollments(List<Enrollment> enrollments) {
    }

    private final Enrollments enrollments;

    EnrollmentsController(Enrollments enrollments) {
        this.enrollments = enrollments;
    }

    @GetMapping(path = "/v1/family/enrollments", produces = "application/json")
    MyEnrollments mine() {
        return new MyEnrollments(enrollments.mine().stream().map(EnrollmentsController::view).toList());
    }

    @PostMapping(path = "/v1/family/enrollments", consumes = "application/json", produces = "application/json")
    Enrollment save(@AuthenticationPrincipal Jwt jwt, @RequestBody EnrollmentDraft d) {
        if (d == null || d.id() == null || d.groupId() == null || d.forWhom() == null
                || (d.guardians() != null && d.guardians().size() > 4)) {
            throw new BusinessError("invalid-request", 400);
        }
        MemberData m = d.member();
        EmergencyContact c = d.emergencyContact();
        return view(enrollments.save(new Enrollments.Draft(d.id(), d.groupId(), d.linkCode(), d.forWhom(),
                m == null ? null : new Enrollments.MemberData(m.name(), m.surnames(), m.birthDate(), m.siblingsInGroup()),
                d.guardians() == null ? List.of() : d.guardians().stream()
                        .map(g -> new Enrollments.EnrolledGuardian(g.name(), g.surnames(), g.relationship(), g.email(), g.isMe()))
                        .toList(),
                c == null ? null : new Enrollments.Contact(c.name(), c.phone()), d.memberEmail()), emailVerified(jwt)));
    }

    @GetMapping(path = "/v1/family/enrollments/{id}", produces = "application/json")
    Enrollment one(@PathVariable UUID id) {
        return view(enrollments.mine(id));
    }

    @PostMapping(path = "/v1/family/enrollments/{id}/submit", produces = "application/json")
    Enrollment submit(@PathVariable UUID id) {
        return view(enrollments.submit(id));
    }

    @PostMapping(path = "/v1/family/enrollments/{id}/withdraw", produces = "application/json")
    Enrollment withdraw(@PathVariable UUID id) {
        return view(enrollments.withdraw(id));
    }

    private static Enrollment view(Enrollments.Application a) {
        Enrollments.MemberData m = a.member();
        Families.Section s = a.expectedSection();
        Enrollments.Contact c = a.emergencyContact();
        return new Enrollment(a.id(), new Group(a.groupId(), a.groupName()), a.forWhom(), a.status(),
                m == null ? new MemberData(null, null, null, null)
                        : new MemberData(m.name(), m.surnames(), m.birthDate(), m.siblingsInGroup()),
                a.roundName(), s == null ? null : new Section(s.id(), s.name(), s.type()),
                a.guardians().stream().map(g -> new Guardian(g.name(), g.surnames(), g.relationship(), g.email(), g.isMe()))
                        .toList(),
                c == null ? null : new EmergencyContact(c.name(), c.phone()), a.memberEmail(), a.groupMessage(),
                a.submittedAt(), a.waitlistedSince(), a.decidedAt(), a.version());
    }

    private static String emailVerified(Jwt jwt) {
        String email = jwt == null ? null : jwt.getClaimAsString("email");
        if (email == null || !Boolean.TRUE.equals(jwt.getClaimAsBoolean("email_verified"))) {
            throw new EmailNotVerified();
        }
        return email;
    }
}
