package app.mikraal.app.bff.family;

import app.mikraal.groups.api.HealthRecords;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.language.Language;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 07. The health record from the app: the approved version, the change under review, the last resolution and
 * the declaration to sign; sending it; and who in the group opened it. Family API types of their own: no account ids,
 * no positions' internal notes. Who may see and send is decided in the groups module. Never cached
 * ({@code Cache-Control: no-store}): the app does not keep health data on disk either.
 */
@RestController("familyHealthController")
class HealthController {

    record FamilyHealthVersion(HealthRecords.Content content, Instant reviewedAt, String outcome) {
    }

    record FamilyHealthChange(UUID id, String status, Instant submittedAt, HealthRecords.Content submitted,
                              HealthRecords.Content result, List<String> changes, String familyMessage, Instant resolvedAt) {
    }

    record HealthDeclaration(String version, String language, String wording, String text, String sha256) {
    }

    record SuggestedContact(String name, String surnames, String relationship) {
    }

    record FamilyHealthRecord(UUID memberId, FamilyHealthVersion approved, FamilyHealthChange pendingChange,
                              FamilyHealthChange lastResolution, HealthRecords.Form form,
                              List<SuggestedContact> suggestedContacts, HealthDeclaration declaration, boolean canSubmit,
                              Boolean unreadable) {
    }

    record SignedHealthDeclaration(String version, String language, String wording, String sha256) {
    }

    record NewHealthChange(UUID id, HealthRecords.Content content, SignedHealthDeclaration declaration) {
    }

    record HealthAccess(Instant at, String name, String surnames, String position) {
    }

    record HealthAccesses(List<HealthAccess> accesses) {
    }

    private final HealthRecords health;

    HealthController(HealthRecords health) {
        this.health = health;
    }

    @GetMapping(path = "/v1/family/children/{id}/health", produces = "application/json")
    ResponseEntity<FamilyHealthRecord> child(@PathVariable UUID id) {
        return noStore(record(health.record(id, Language.current())));
    }

    @PostMapping(path = "/v1/family/children/{id}/health/change-requests", consumes = "application/json", produces = "application/json")
    ResponseEntity<FamilyHealthChange> submitChild(@PathVariable UUID id, @RequestBody NewHealthChange n,
                                                   @RequestHeader(VersionFilter.HEADER) String app) {
        return noStore(change(health.submit(id, newChange(n, app))));
    }

    @GetMapping(path = "/v1/family/children/{id}/health/accesses", produces = "application/json")
    ResponseEntity<HealthAccesses> childAccesses(@PathVariable UUID id) {
        return noStore(accesses(health.accesses(id)));
    }

    @GetMapping(path = "/v1/family/me/health", produces = "application/json")
    ResponseEntity<FamilyHealthRecord> mine() {
        return noStore(record(health.myRecord(Language.current())));
    }

    @PostMapping(path = "/v1/family/me/health/change-requests", consumes = "application/json", produces = "application/json")
    ResponseEntity<FamilyHealthChange> submitMine(@RequestBody NewHealthChange n, @RequestHeader(VersionFilter.HEADER) String app) {
        return noStore(change(health.submitMine(newChange(n, app))));
    }

    @GetMapping(path = "/v1/family/me/health/accesses", produces = "application/json")
    ResponseEntity<HealthAccesses> myAccesses() {
        return noStore(accesses(health.myAccesses()));
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }

    private static HealthRecords.NewChange newChange(NewHealthChange n, String app) {
        if (n == null || n.declaration() == null) {
            throw new BusinessError("invalid-request", 400);
        }
        SignedHealthDeclaration d = n.declaration();
        return new HealthRecords.NewChange(n.id(), n.content(), d.version(), d.language(), d.wording(), d.sha256(), app);
    }

    private static FamilyHealthRecord record(HealthRecords.FamilyRecord r) {
        HealthRecords.Declaration d = r.declaration();
        return new FamilyHealthRecord(r.memberId(),
                r.approved() == null ? null : new FamilyHealthVersion(r.approved().content(), r.approved().reviewedAt(), r.approved().outcome()),
                change(r.pendingChange()), change(r.lastResolution()), r.form(),
                r.suggestedContacts().stream().map(s -> new SuggestedContact(s.name(), s.surnames(), s.relationship())).toList(),
                new HealthDeclaration(d.version(), d.language(), d.wording(), d.text(), d.sha256()), r.canSubmit(),
                r.unreadable() ? Boolean.TRUE : null);
    }

    private static FamilyHealthChange change(HealthRecords.Change c) {
        if (c == null) {
            return null;
        }
        return new FamilyHealthChange(c.id(), c.status(), c.submittedAt(), c.submitted(), c.result(), c.changes(),
                c.familyMessage(), c.resolvedAt());
    }

    private static HealthAccesses accesses(List<HealthRecords.Access> list) {
        return new HealthAccesses(list.stream().map(a -> new HealthAccess(a.at(), a.name(), a.surnames(), a.position())).toList());
    }
}
