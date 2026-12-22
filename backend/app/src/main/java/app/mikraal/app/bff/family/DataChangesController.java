package app.mikraal.app.bff.family;

import app.mikraal.groups.api.MemberDataChanges;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 08. A child's (or the holder's own) data change requests, from the app. Family types of its own: nothing of
 * who in the kraal decided, nor the record's current value next to the request. The rules and the permissions are in
 * the groups module.
 */
@RestController("familyDataChangesController")
class DataChangesController {

    record Address(String line, String postalCode, String municipality, String province) {
    }

    record MemberData(String name, String surnames, LocalDate birthDate, Address address, String phone, String school) {
    }

    record NewDataChange(UUID id, List<String> fields, MemberData before, MemberData value) {
    }

    record FieldDecision(String field, String decision, String reason) {
    }

    record FamilySubmitter(String name, boolean isMe) {
    }

    record FamilyDataChange(UUID id, String status, List<String> fields, MemberData before, MemberData value,
                            List<FieldDecision> decisions, Instant submittedAt, FamilySubmitter submittedBy, Instant resolvedAt) {
    }

    record FamilyDataChanges(List<FamilyDataChange> changeRequests, MemberData current, boolean schoolAsked) {
    }

    private final MemberDataChanges changes;

    DataChangesController(MemberDataChanges changes) {
        this.changes = changes;
    }

    @GetMapping(path = "/v1/family/children/{id}/data-change-requests", produces = "application/json")
    FamilyDataChanges list(@PathVariable UUID id) {
        return view(changes.changes(id));
    }

    @PostMapping(path = "/v1/family/children/{id}/data-change-requests", consumes = "application/json", produces = "application/json")
    FamilyDataChange submit(@PathVariable UUID id, @RequestBody NewDataChange body) {
        return view(changes.submit(id, request(body)));
    }

    @GetMapping(path = "/v1/family/me/data-change-requests", produces = "application/json")
    FamilyDataChanges mine() {
        return view(changes.myChanges());
    }

    @PostMapping(path = "/v1/family/me/data-change-requests", consumes = "application/json", produces = "application/json")
    FamilyDataChange submitMine(@RequestBody NewDataChange body) {
        return view(changes.submitMine(request(body)));
    }

    private static MemberDataChanges.NewChange request(NewDataChange b) {
        if (b == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return new MemberDataChanges.NewChange(b.id(), b.fields(), data(b.before()), data(b.value()));
    }

    private static MemberDataChanges.MemberData data(MemberData d) {
        if (d == null) {
            return null;
        }
        Address a = d.address();
        return new MemberDataChanges.MemberData(d.name(), d.surnames(), d.birthDate(),
                a == null ? null : new MemberDataChanges.Address(a.line(), a.postalCode(), a.municipality(), a.province()),
                d.phone(), d.school());
    }

    static MemberData data(MemberDataChanges.MemberData d) {
        if (d == null) {
            return null;
        }
        MemberDataChanges.Address a = d.address();
        return new MemberData(d.name(), d.surnames(), d.birthDate(),
                a == null ? null : new Address(a.line(), a.postalCode(), a.municipality(), a.province()), d.phone(), d.school());
    }

    private static FamilyDataChanges view(MemberDataChanges.FamilyChanges c) {
        return new FamilyDataChanges(c.changeRequests().stream().map(DataChangesController::view).toList(), data(c.current()),
                c.schoolAsked());
    }

    private static FamilyDataChange view(MemberDataChanges.Change c) {
        return new FamilyDataChange(c.id(), c.status(), c.fields(), data(c.before()), data(c.value()),
                c.decisions().stream().map(d -> new FieldDecision(d.field(), d.decision(), d.reason())).toList(),
                c.submittedAt(), c.submittedBy() == null ? null : new FamilySubmitter(c.submittedBy().name(), c.submittedBy().isMe()),
                c.resolvedAt());
    }
}
