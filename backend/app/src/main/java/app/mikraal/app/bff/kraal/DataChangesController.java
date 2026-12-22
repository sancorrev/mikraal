package app.mikraal.app.bff.kraal;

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
 * Package 08. Data changes to review in the kraal web: the comparator with the three values of each field and the
 * decision per field. Kraal types of its own. The rules and the permissions are in the groups module.
 */
@RestController("kraalDataChangesController")
class DataChangesController {

    record Section(UUID id, String name, String type) {
    }

    record Member(UUID id, String name, String surnames, Section section) {
    }

    record Address(String line, String postalCode, String municipality, String province) {
    }

    record MemberData(String name, String surnames, LocalDate birthDate, Address address, String phone, String school) {
    }

    record FieldDecision(String field, String decision, String reason) {
    }

    record PersonName(UUID personId, String name, String surnames) {
    }

    record DataChangeSummary(UUID id, Member member, List<String> fields, Instant submittedAt) {
    }

    record DataChangeInbox(List<DataChangeSummary> changeRequests) {
    }

    record KraalDataChange(UUID id, String status, Member member, List<String> fields, MemberData before, MemberData current,
                           MemberData value, List<String> currentChanged, List<FieldDecision> decisions, Instant submittedAt,
                           PersonName submittedBy, String capacity, boolean outsideSectionAge, Instant resolvedAt,
                           PersonName resolvedBy, boolean canResolve) {
    }

    record DataChangeResolution(List<FieldDecision> decisions) {
    }

    private final MemberDataChanges changes;

    DataChangesController(MemberDataChanges changes) {
        this.changes = changes;
    }

    @GetMapping(path = "/v1/kraal/data-change-requests", produces = "application/json")
    DataChangeInbox inbox() {
        return new DataChangeInbox(changes.inbox().stream()
                .map(s -> new DataChangeSummary(s.id(), member(s.member()), s.fields(), s.submittedAt())).toList());
    }

    @GetMapping(path = "/v1/kraal/data-change-requests/{id}", produces = "application/json")
    KraalDataChange change(@PathVariable UUID id) {
        return view(changes.change(id));
    }

    @PostMapping(path = "/v1/kraal/data-change-requests/{id}/resolve", consumes = "application/json", produces = "application/json")
    KraalDataChange resolve(@PathVariable UUID id, @RequestBody DataChangeResolution body) {
        if (body == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return view(changes.resolve(id, body.decisions() == null ? null : body.decisions().stream()
                .map(d -> d == null ? null : new MemberDataChanges.Decision(d.field(), d.decision(), d.reason())).toList()));
    }

    private static Member member(MemberDataChanges.Member m) {
        return new Member(m.id(), m.name(), m.surnames(),
                m.section() == null ? null : new Section(m.section().id(), m.section().name(), m.section().type()));
    }

    private static MemberData data(MemberDataChanges.MemberData d) {
        if (d == null) {
            return null;
        }
        MemberDataChanges.Address a = d.address();
        return new MemberData(d.name(), d.surnames(), d.birthDate(),
                a == null ? null : new Address(a.line(), a.postalCode(), a.municipality(), a.province()), d.phone(), d.school());
    }

    private static PersonName person(MemberDataChanges.Submitter s) {
        return s == null ? null : new PersonName(s.personId(), s.name(), s.surnames());
    }

    private static KraalDataChange view(MemberDataChanges.Change c) {
        return new KraalDataChange(c.id(), c.status(), member(c.member()), c.fields(), data(c.before()), data(c.current()),
                data(c.value()), c.currentChanged(),
                c.decisions().stream().map(d -> new FieldDecision(d.field(), d.decision(), d.reason())).toList(),
                c.submittedAt(), person(c.submittedBy()), c.capacity(), c.outsideSectionAge(), c.resolvedAt(),
                person(c.resolvedBy()), c.canResolve());
    }
}
