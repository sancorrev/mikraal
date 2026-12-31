package app.mikraal.app.bff.family;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import app.mikraal.groups.api.DataExports;
import app.mikraal.groups.api.RightsRequests;
import app.mikraal.platform.language.Language;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Package 14. The family's rights over its data: how long it is kept, a copy of it, and asking to leave or to have it deleted. */
@RestController
class PrivacyController {

    record RetentionRule(String category, int keepFor, String unit, String onErasure) {
    }

    record PrivacyPerson(UUID id, String name, String surnames, boolean isMe, boolean inGroup, LocalDate lastDay, boolean canAsk,
                         List<String> whoCanAsk, UUID openRequestId) {
    }

    record Privacy(int answerWithinMonths, int copyAvailableHours, boolean draft, List<RetentionRule> retention, List<PrivacyPerson> people) {
    }

    record RightsMember(UUID id, String name, String surnames, boolean isMe) {
    }

    record NewDataExport(UUID id, UUID memberId) {
    }

    record DataExport(UUID id, RightsMember member, String status, Instant requestedAt, Instant readyAt, Instant expiresAt, Long size,
                      Integer filesLeftOut) {
    }

    record DataExportList(List<DataExport> exports) {
    }

    record NewRightsRequest(UUID id, UUID memberId, String kind) {
    }

    record FamilyRightsRequest(UUID id, String kind, String status, RightsMember member, Instant submittedAt, boolean submittedByMe,
                               String submittedByName, LocalDate answerBy, Instant resolvedAt, LocalDate lastDay, String reason, boolean canCancel) {
    }

    record FamilyRightsRequests(List<FamilyRightsRequest> requests) {
    }

    private final RightsRequests rights;
    private final DataExports exports;

    PrivacyController(RightsRequests rights, DataExports exports) {
        this.rights = rights;
        this.exports = exports;
    }

    @GetMapping(path = "/v1/family/privacy", produces = "application/json")
    Privacy privacy() {
        RightsRequests.Privacy p = rights.privacy();
        return new Privacy(p.answerWithinMonths(), p.copyAvailableHours(), p.draft(),
                p.retention().stream().map(r -> new RetentionRule(r.category().key(), r.keepFor(), r.unit().name().toLowerCase(java.util.Locale.ROOT),
                        r.erase() ? "erase" : "keep")).toList(),
                p.people().stream().map(x -> new PrivacyPerson(x.person().id(), x.person().name(), x.person().surnames(), x.person().isMe(),
                        x.inGroup(), x.lastDay(), x.canAsk(), x.whoCanAsk(), x.openRequestId())).toList());
    }

    @GetMapping(path = "/v1/family/data-exports", produces = "application/json")
    DataExportList exports() {
        return new DataExportList(exports.mine().stream().map(PrivacyController::view).toList());
    }

    @PostMapping(path = "/v1/family/data-exports", consumes = "application/json", produces = "application/json")
    @ResponseStatus(HttpStatus.ACCEPTED)
    DataExport requestExport(@RequestBody NewDataExport b) {
        return view(exports.request(b.id(), b.memberId(), Language.current()));
    }

    @GetMapping(path = "/v1/family/data-exports/{id}/content", produces = "application/zip")
    ResponseEntity<byte[]> download(@PathVariable UUID id) {
        DataExports.File f = exports.open(id);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("application/zip")).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(f.name()).build().toString())
                .header("X-Content-Type-Options", "nosniff").body(f.content());
    }

    @GetMapping(path = "/v1/family/rights-requests", produces = "application/json")
    FamilyRightsRequests requests() {
        return new FamilyRightsRequests(rights.mine().stream().map(PrivacyController::view).toList());
    }

    @PostMapping(path = "/v1/family/rights-requests", consumes = "application/json", produces = "application/json")
    FamilyRightsRequest send(@RequestBody NewRightsRequest b) {
        return view(rights.send(b.id(), b.memberId(), b.kind()));
    }

    @PostMapping(path = "/v1/family/rights-requests/{id}/cancel", produces = "application/json")
    FamilyRightsRequest cancel(@PathVariable UUID id) {
        return view(rights.cancel(id));
    }

    private static DataExport view(DataExports.DataExport e) {
        DataExports.Member m = e.member();
        return new DataExport(e.id(), m == null ? null : new RightsMember(m.id(), m.name(), m.surnames(), m.isMe()), e.status(), e.requestedAt(),
                e.readyAt(), e.expiresAt(), e.size(), e.filesLeftOut());
    }

    private static FamilyRightsRequest view(RightsRequests.FamilyRequest r) {
        RightsRequests.Person m = r.member();
        return new FamilyRightsRequest(r.id(), r.kind(), r.status(), new RightsMember(m.id(), m.name(), m.surnames(), m.isMe()), r.submittedAt(),
                r.submittedByMe(), r.submittedByName(), r.answerBy(), r.resolvedAt(), r.lastDay(), r.reason(), r.canCancel());
    }
}
