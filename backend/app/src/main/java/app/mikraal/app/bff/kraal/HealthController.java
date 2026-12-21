package app.mikraal.app.bff.kraal;

import app.mikraal.groups.api.DocumentReview;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.HealthRecords;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 07. The health record in the kraal web: opening it (recorded), the changes to review and the group's extra
 * fields. Kraal API types of their own. Who may see, decide and configure is decided in the groups module; every
 * answer with health data is {@code Cache-Control: no-store}.
 */
@RestController("kraalHealthController")
class HealthController {

    record PersonName(String name, String surnames) {
    }

    record Section(UUID id, String name, String type) {
    }

    record HealthMember(UUID id, String name, String surnames, Section section) {
    }

    record KraalHealthVersion(HealthRecords.Content content, Instant reviewedAt, String outcome, PersonName reviewedBy) {
    }

    record PendingHealthChange(UUID id, Instant submittedAt) {
    }

    record KraalHealthRecord(UUID memberId, KraalHealthVersion approved, PendingHealthChange pendingChange,
                             HealthRecords.Form form, boolean accessRecorded, Boolean unreadable) {
    }

    record HealthChangeSummary(UUID id, String kind, Instant submittedAt, HealthMember member) {
    }

    record HealthChangeInbox(List<HealthChangeSummary> changeRequests) {
    }

    record KraalHealthChange(UUID id, String status, HealthMember member, Instant submittedAt, PersonName submittedBy,
                             String capacity, HealthRecords.Content submitted, HealthRecords.Content current,
                             List<String> changes, HealthRecords.Content result, String familyMessage, Instant resolvedAt,
                             PersonName resolvedBy, boolean canResolve) {
    }

    record HealthAdjustment(HealthRecords.Content content, String familyMessage) {
    }

    record HealthRejection(String familyMessage) {
    }

    private final HealthRecords health;

    HealthController(HealthRecords health) {
        this.health = health;
    }

    @GetMapping(path = "/v1/kraal/members/{id}/health", produces = "application/json")
    ResponseEntity<KraalHealthRecord> member(@PathVariable UUID id) {
        HealthRecords.KraalRecord r = health.kraalRecord(id);
        HealthRecords.Version v = r.approved();
        return noStore(new KraalHealthRecord(r.memberId(),
                v == null ? null : new KraalHealthVersion(v.content(), v.reviewedAt(), v.outcome(), name(v.reviewedBy())),
                r.pendingChangeId() == null ? null : new PendingHealthChange(r.pendingChangeId(), r.pendingSubmittedAt()),
                r.form(), true, r.unreadable() ? Boolean.TRUE : null));
    }

    @GetMapping(path = "/v1/kraal/health-change-requests", produces = "application/json")
    ResponseEntity<HealthChangeInbox> inbox() {
        return noStore(new HealthChangeInbox(health.inbox().stream().map(s -> new HealthChangeSummary(s.id(), "health-record",
                s.submittedAt(), new HealthMember(s.memberId(), s.memberName(), s.memberSurnames(), section(s.section())))).toList()));
    }

    @GetMapping(path = "/v1/kraal/health-change-requests/{id}", produces = "application/json")
    ResponseEntity<KraalHealthChange> change(@PathVariable UUID id) {
        return noStore(change(health.change(id)));
    }

    @PostMapping(path = "/v1/kraal/health-change-requests/{id}/approve", produces = "application/json")
    ResponseEntity<KraalHealthChange> approve(@PathVariable UUID id) {
        return noStore(change(health.approve(id)));
    }

    @PostMapping(path = "/v1/kraal/health-change-requests/{id}/adjust", consumes = "application/json", produces = "application/json")
    ResponseEntity<KraalHealthChange> adjust(@PathVariable UUID id, @RequestBody HealthAdjustment a) {
        if (a == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return noStore(change(health.adjust(id, a.content(), a.familyMessage())));
    }

    @PostMapping(path = "/v1/kraal/health-change-requests/{id}/reject", consumes = "application/json", produces = "application/json")
    ResponseEntity<KraalHealthChange> reject(@PathVariable UUID id, @RequestBody HealthRejection r) {
        if (r == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return noStore(change(health.reject(id, r.familyMessage())));
    }

    @GetMapping(path = "/v1/kraal/health-form", produces = "application/json")
    HealthRecords.Form form() {
        return health.form();
    }

    @PutMapping(path = "/v1/kraal/health-form", consumes = "application/json", produces = "application/json")
    HealthRecords.Form changeForm(@RequestBody HealthRecords.Form f) {
        return health.changeForm(f);
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }

    private static KraalHealthChange change(HealthRecords.Change c) {
        return new KraalHealthChange(c.id(), c.status(), new HealthMember(c.memberId(), c.memberName(), c.memberSurnames(),
                section(c.section())), c.submittedAt(), name(c.submittedBy()), c.capacity(), c.submitted(), c.current(),
                c.changes(), c.result(), c.familyMessage(), c.resolvedAt(), name(c.resolvedBy()), c.canResolve());
    }

    private static PersonName name(DocumentReview.PersonName p) {
        return p == null ? null : new PersonName(p.name(), p.surnames());
    }

    private static Section section(Families.Section s) {
        return s == null ? null : new Section(s.id(), s.name(), s.type());
    }
}
