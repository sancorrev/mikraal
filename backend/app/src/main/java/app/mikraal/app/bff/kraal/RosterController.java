package app.mikraal.app.bff.kraal;

import app.mikraal.groups.api.Roster;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Invitations;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 03. Roster, member record, guardian rights, manual registration and invitations for the kraal web.
 * It only adapts and composes; permissions are checked in the groups module. Kraal API types of its own.
 */
@RestController
class RosterController {

    record Section(UUID id, String name, String type) {
    }

    record HolderStatus(String appState, boolean confirmed) {
    }

    record RosterGuardian(UUID personId, String name, String surnames, String appState) {
    }

    record RefusedConsent(UUID documentTypeId, String name) {
    }

    record RosterMember(UUID id, String name, String surnames, Section section, boolean adult,
                            HolderStatus holder, List<RosterGuardian> guardians, int pendingDocuments,
                            List<RefusedConsent> refusedConsents) {
    }

    record RosterResponse(List<RosterMember> members) {
    }

    record RecordGuardian(UUID personId, String name, String surnames, String relationship, Integer contactOrder,
                          Set<String> rights, boolean holderDecides, String appState) {
    }

    record KraalInvitation(UUID id, UUID personId, String email, String status, Instant createdAt, Instant expiresIn) {
    }

    record RightsChangeDone(UUID guardianId, Set<String> before, Set<String> after, String origin, String reason,
                                 UUID byAccountId, Instant in) {
    }

    record MemberRecord(UUID id, String name, String surnames, LocalDate birthDate, Section section,
                           String inGroupSince, boolean adult, HolderStatus holder, List<RecordGuardian> guardians,
                           List<KraalInvitation> invitations, List<RightsChangeDone> rightsHistory, Address address,
                           String phone, String school, boolean outsideSectionAge, UUID pendingDataChangeId, long version) {
    }

    record Address(String line, String postalCode, String municipality, String province) {
    }

    record RightsChange(Set<String> rights, String reason) {
    }

    record NewInvitation(UUID id, UUID personId, String email) {
    }

    record InvitationBatch(List<NewInvitation> invitations) {
    }

    record InvitationsSent(List<KraalInvitation> invitations) {
    }

    record NewGuardian(UUID id, String name, String surnames, String relationship, Set<String> rights) {
    }

    record MemberRegistration(UUID id, String name, String surnames, LocalDate birthDate, UUID sectionId,
                          List<NewGuardian> guardians) {
    }

    private static final java.util.regex.Pattern EMAIL = java.util.regex.Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final Roster roster;
    private final Invitations invitations;

    RosterController(Roster roster, Invitations invitations) {
        this.roster = roster;
        this.invitations = invitations;
    }

    @GetMapping(path = "/v1/kraal/members", produces = "application/json")
    RosterResponse list(@RequestParam(required = false) UUID section, @RequestParam(required = false) String q,
                          @RequestParam(required = false) Boolean adults,
                          @RequestParam(required = false) String documents) {
        if ((q != null && q.length() > 80) || (documents != null && !documents.equals("pending"))) {
            throw new BusinessError("invalid-request", 400);
        }
        return new RosterResponse(roster.list(section, q, adults, "pending".equals(documents)).stream()
                .map(e -> new RosterMember(e.id(), e.name(),
                e.surnames(), section(e.section()), e.adult(), holder(e.holder()),
                e.guardians().stream().map(t -> new RosterGuardian(t.personId(), t.name(), t.surnames(), t.appState())).toList(),
                e.pendingDocuments(),
                e.refusedConsents().stream().map(c -> new RefusedConsent(c.documentTypeId(), c.name())).toList()))
                .toList());
    }

    @PostMapping(path = "/v1/kraal/members", consumes = "application/json", produces = "application/json")
    MemberRecord registration(@RequestBody MemberRegistration a) {
        if (a == null || a.guardians() == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return details(roster.register(new Roster.ManualRegistration(a.id(), a.name(), a.surnames(), a.birthDate(), a.sectionId(),
                a.guardians().stream().map(t -> new Roster.NewGuardian(t.id(), t.name(), t.surnames(), t.relationship(), t.rights()))
                        .toList())));
    }

    @GetMapping(path = "/v1/kraal/members/{id}", produces = "application/json")
    MemberRecord view(@PathVariable UUID id) {
        return details(roster.details(id));
    }

    @PutMapping(path = "/v1/kraal/members/{id}/guardians/{guardianId}/rights", consumes = "application/json",
                produces = "application/json")
    MemberRecord change(@PathVariable UUID id, @PathVariable UUID guardianId, @RequestBody RightsChange change) {
        if (change == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return details(roster.changeRights(id, guardianId, change.rights(), change.reason()));
    }

    @PostMapping(path = "/v1/kraal/invitations", consumes = "application/json", produces = "application/json")
    InvitationsSent invite(@RequestBody InvitationBatch batch) {
        if (batch == null || batch.invitations() == null || batch.invitations().isEmpty() || batch.invitations().size() > 100
            || batch.invitations().stream().anyMatch(i -> i.id() == null || i.personId() == null || i.email() == null
                    || i.email().length() > 254 || !EMAIL.matcher(i.email()).matches())) {
            throw new BusinessError("invalid-request", 400);
        }
        return new InvitationsSent(invitations.invite(batch.invitations().stream()
                .map(i -> new Invitations.Request(i.id(), i.personId(), i.email())).toList())
                .stream().map(RosterController::invitation).toList());
    }

    @DeleteMapping(path = "/v1/kraal/invitations/{id}")
    ResponseEntity<Void> cancel(@PathVariable UUID id) {
        invitations.cancel(id);
        return ResponseEntity.noContent().build();
    }

    private static MemberRecord details(Roster.Details f) {
        Roster.Member e = f.member();
        return new MemberRecord(e.id(), e.name(), e.surnames(), f.birthDate(), section(e.section()), f.inGroupSince(),
                e.adult(), holder(e.holder()),
                e.guardians().stream().map(t -> new RecordGuardian(t.personId(), t.name(), t.surnames(), t.relationship(),
                        t.contactOrder(), t.rights(), t.holderDecides(), t.appState())).toList(),
                ifGiven(f.invitations(), RosterController::invitation),
                ifGiven(f.history(), h -> new RightsChangeDone(h.guardianId(), h.before(), h.after(), h.origin(),
                        h.reason(), h.byAccountId(), h.in())),
                address(f.data().data().address()), f.data().data().phone(), f.data().data().school(),
                f.data().outsideSectionAge(), f.data().pendingChangeId(), f.version());
    }

    /** What the module does not give this person is absent, not empty. */
    private static <T, R> List<R> ifGiven(List<T> given, Function<T, R> each) {
        return given == null ? null : given.stream().map(each).toList();
    }

    private static KraalInvitation invitation(Invitations.View v) {
        return new KraalInvitation(v.id(), v.personId(), v.email(), v.status(), v.createdAt(), v.expiresIn());
    }

    private static HolderStatus holder(Roster.HolderStatus t) {
        return t == null ? null : new HolderStatus(t.appState(), t.confirmed());
    }

    static Address address(app.mikraal.groups.api.MemberDataChanges.Address a) {
        return a == null ? null : new Address(a.line(), a.postalCode(), a.municipality(), a.province());
    }

    private static Section section(Families.Section s) {
        return s == null ? null : new Section(s.id(), s.name(), s.type());
    }
}
