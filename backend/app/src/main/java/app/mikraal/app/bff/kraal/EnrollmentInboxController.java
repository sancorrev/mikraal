package app.mikraal.app.bff.kraal;

import app.mikraal.groups.api.EnrollmentManagement;
import app.mikraal.groups.api.Enrollments;
import app.mikraal.groups.api.Families;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 04. The kraal's enrollment inbox: list, detail, admit, waitlist, reject and block the applicant's account,
 * plus the "I'm already in this group" requests. It only adapts; who sees and decides each application is checked
 * in the groups module. Kraal API types of its own (with the internal note, which the family API never has).
 */
@RestController
class EnrollmentInboxController {

    private static final Set<String> STATUSES = java.util.Collections.unmodifiableSet(new java.util.HashSet<>(java.util.List.of("submitted", "waitlisted", "admitted", "rejected", "withdrawn")));

    record Section(UUID id, String name, String type) {
    }

    record SectionOccupancy(Section section, int taken, Integer capacity) {
    }

    record InboxEnrollment(UUID id, String status, String forWhom, String name, String surnames, LocalDate birthDate,
                           int ageInRound, Section section, Instant submittedAt, Instant waitlistedSince,
                           List<String> notices) {
    }

    record EnrollmentInbox(List<SectionOccupancy> sections, List<InboxEnrollment> enrollments) {
    }

    record RequestedGuardian(int index, String name, String surnames, String relationship, String email,
                             boolean applicant) {
    }

    record EmergencyContact(String name, String phone) {
    }

    record KraalEnrollment(UUID id, String status, String forWhom, String name, String surnames, LocalDate birthDate,
                           int ageInRound, Section section, String siblingsInGroup, List<String> notices,
                           List<UUID> possibleDuplicates, List<RequestedGuardian> guardians,
                           EmergencyContact emergencyContact, String memberEmail, String familyMessage,
                           String internalNote, UUID memberId, Instant submittedAt, Instant waitlistedSince,
                           Instant decidedAt, long version) {
    }

    record GuardianRights(Integer index, Set<String> rights) {
    }

    record Admission(Boolean confirmOverCapacity, UUID sectionId, List<GuardianRights> rights) {
    }

    record Rejection(String familyMessage, String internalNote) {
    }

    record LinkRequestView(UUID id, String name, String surnames, LocalDate birthDate, Instant createdAt, UUID matches) {
    }

    record LinkRequests(List<LinkRequestView> requests) {
    }

    private final EnrollmentManagement management;

    EnrollmentInboxController(EnrollmentManagement management) {
        this.management = management;
    }

    @GetMapping(path = "/v1/kraal/enrollments", produces = "application/json")
    EnrollmentInbox list(@RequestParam(required = false) String status, @RequestParam(required = false) UUID section) {
        if (status != null && !STATUSES.contains(status)) {
            throw new BusinessError("invalid-request", 400);
        }
        EnrollmentManagement.Inbox inbox = management.list(status, section);
        return new EnrollmentInbox(inbox.sections().stream().map(EnrollmentInboxController::occupancy).toList(),
                inbox.enrollments().stream().map(i -> new InboxEnrollment(i.id(), i.status(), i.forWhom(), i.name(),
                        i.surnames(), i.birthDate(), i.ageInRound(), section(i.section()), i.submittedAt(),
                        i.waitlistedSince(), i.notices())).toList());
    }

    @GetMapping(path = "/v1/kraal/enrollments/{id}", produces = "application/json")
    KraalEnrollment view(@PathVariable UUID id) {
        return detail(management.detail(id));
    }

    @PostMapping(path = "/v1/kraal/enrollments/{id}/admit", produces = "application/json")
    KraalEnrollment admit(@PathVariable UUID id, @RequestBody(required = false) Admission a) {
        Map<Integer, Set<String>> rights = null;
        if (a != null && a.rights() != null) {
            rights = new HashMap<>();
            for (GuardianRights r : a.rights()) {
                if (r == null || r.index() == null || r.index() < 0 || r.rights() == null
                        || rights.put(r.index(), Set.copyOf(r.rights())) != null) {
                    throw new BusinessError("invalid-request", 400);
                }
            }
        }
        boolean confirm = a != null && Boolean.TRUE.equals(a.confirmOverCapacity());
        return detail(management.admit(id, new EnrollmentManagement.Admission(confirm, a == null ? null : a.sectionId(), rights)));
    }

    @PostMapping(path = "/v1/kraal/enrollments/{id}/waitlist", produces = "application/json")
    KraalEnrollment waitlist(@PathVariable UUID id) {
        return detail(management.wait(id));
    }

    @PostMapping(path = "/v1/kraal/enrollments/{id}/reject", produces = "application/json")
    KraalEnrollment reject(@PathVariable UUID id, @RequestBody(required = false) Rejection r) {
        String familyMessage = r == null ? null : r.familyMessage();
        String internalNote = r == null ? null : r.internalNote();
        if ((familyMessage != null && familyMessage.length() > 1000) || (internalNote != null && internalNote.length() > 2000)) {
            throw new BusinessError("invalid-request", 400);
        }
        return detail(management.reject(id, familyMessage, internalNote));
    }

    @PostMapping(path = "/v1/kraal/enrollments/{id}/block-account")
    ResponseEntity<Void> blockAccount(@PathVariable UUID id) {
        management.blockAccount(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping(path = "/v1/kraal/link-requests", produces = "application/json")
    LinkRequests linkRequests() {
        return new LinkRequests(management.linkRequests().stream().map(r -> new LinkRequestView(r.id(), r.name(),
                r.surnames(), r.birthDate(), r.createdAt(), r.matches())).toList());
    }

    @PostMapping(path = "/v1/kraal/link-requests/{id}/handle")
    ResponseEntity<Void> handle(@PathVariable UUID id) {
        management.handleRequest(id);
        return ResponseEntity.noContent().build();
    }

    static SectionOccupancy occupancy(EnrollmentManagement.Occupancy o) {
        return new SectionOccupancy(section(o.section()), o.taken(), o.capacity());
    }

    private static KraalEnrollment detail(EnrollmentManagement.Detail d) {
        EnrollmentManagement.InboxItem i = d.summary();
        Enrollments.Contact c = d.emergencyContact();
        return new KraalEnrollment(i.id(), i.status(), i.forWhom(), i.name(), i.surnames(), i.birthDate(), i.ageInRound(),
                section(i.section()), d.siblingsInGroup(), i.notices(), d.possibleDuplicates(),
                d.guardians().stream().map(g -> new RequestedGuardian(g.index(), g.name(), g.surnames(), g.relationship(),
                        g.email(), g.applicant())).toList(),
                c == null ? null : new EmergencyContact(c.name(), c.phone()), d.memberEmail(), d.familyMessage(),
                d.internalNote(), d.memberId(), i.submittedAt(), i.waitlistedSince(), d.decidedAt(), d.version());
    }

    static Section section(Families.Section s) {
        return s == null ? null : new Section(s.id(), s.name(), s.type());
    }
}
