package app.mikraal.app.bff.family;

import app.mikraal.groups.api.Documents;
import app.mikraal.platform.errors.BusinessError;
import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

/**
 * Package 05. A family's documents: what each child (or the holder themselves) has to deliver, uploading the pages
 * and delivering them. Family API types of their own: no reviewer account, no submitter, no kraal fields. The rules
 * and permissions live in the groups module.
 */
@RestController
class DocumentsController {

    record DocumentFile(UUID id, String name, String mimeType, long size) {
    }

    record DocumentContent(List<DocumentFile> files, LocalDate expiresOn) {
    }

    record FamilyDocumentType(UUID id, String name, String explanation, String documentClass, String category,
                              String validity, boolean mandatory, boolean requiresSignature, String answerKind) {
    }

    record FamilyChangeRequest(UUID id, UUID memberId, UUID documentTypeId, String status, Instant submittedAt,
                               DocumentContent submitted, DocumentContent result, String familyMessage, Instant resolvedAt) {
    }

    record FamilyDocument(FamilyDocumentType type, String status, boolean actionNeeded, boolean requested, boolean counts,
                          LocalDate expiresOn, FamilyChangeRequest openRequest, FamilyChangeRequest lastRejected,
                          SignaturesController.FamilySignature signature) {
    }

    record DocumentOverview(UUID memberId, int upToDate, int total, List<FamilyDocument> documents) {
    }

    record CurrentVersion(DocumentContent content, Instant approvedAt, String outcome) {
    }

    record FamilyDocumentDetail(FamilyDocument document, String reviewer, List<String> visibleTo, CurrentVersion current,
                                List<FamilyChangeRequest> history, List<SignaturesController.FamilySignature> signatures) {
    }

    record NewFileUpload(UUID id, UUID memberId, UUID documentTypeId, String mimeType, Long size, String name) {
    }

    record FileUpload(UUID id, URI uploadUrl, String method, Map<String, String> headers, Instant expiresAt) {
    }

    record NewChangeRequest(UUID id, UUID memberId, UUID documentTypeId, List<UUID> fileIds, LocalDate expiresOn) {
    }

    record FileLink(URI url, Instant expiresAt) {
    }

    private final Documents documents;

    DocumentsController(Documents documents) {
        this.documents = documents;
    }

    @GetMapping(path = "/v1/family/children/{id}/documents", produces = "application/json")
    DocumentOverview childDocuments(@PathVariable UUID id) {
        return overview(documents.childDocuments(id));
    }

    @GetMapping(path = "/v1/family/children/{id}/documents/{typeId}", produces = "application/json")
    FamilyDocumentDetail childDocument(@PathVariable UUID id, @PathVariable UUID typeId) {
        return detail(documents.childDocument(id, typeId));
    }

    @GetMapping(path = "/v1/family/me/documents", produces = "application/json")
    DocumentOverview myDocuments() {
        return overview(documents.myDocuments());
    }

    @GetMapping(path = "/v1/family/me/documents/{typeId}", produces = "application/json")
    FamilyDocumentDetail myDocument(@PathVariable UUID typeId) {
        return detail(documents.myDocument(typeId));
    }

    @PostMapping(path = "/v1/family/files", consumes = "application/json", produces = "application/json")
    FileUpload startUpload(@RequestBody NewFileUpload u) {
        if (u == null || u.size() == null || (u.name() != null && u.name().length() > 255)) {
            throw new BusinessError("invalid-request", 400);
        }
        Documents.Upload r = documents.startUpload(new Documents.NewUpload(u.id(), u.memberId(), u.documentTypeId(),
                u.mimeType(), u.size(), u.name()));
        return new FileUpload(r.id(), r.uploadUrl(), "PUT", r.headers(), r.expiresAt());
    }

    @GetMapping(path = "/v1/family/files/{id}/link", produces = "application/json")
    FileLink link(@PathVariable UUID id) {
        Documents.Link l = documents.link(id);
        return new FileLink(url(l.token()), l.expiresAt());
    }

    @PostMapping(path = "/v1/family/change-requests", consumes = "application/json", produces = "application/json")
    FamilyChangeRequest submit(@RequestBody NewChangeRequest r) {
        if (r == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return request(documents.submit(new Documents.NewRequest(r.id(), r.memberId(), r.documentTypeId(), r.fileIds(),
                r.expiresOn())));
    }

    @PostMapping(path = "/v1/family/change-requests/{id}/withdraw", produces = "application/json")
    FamilyChangeRequest withdraw(@PathVariable UUID id) {
        return request(documents.withdraw(id));
    }

    // --- mapping ---

    /** The link to the common route that opens the file. It is a credential: never logged. */
    static URI url(String token) {
        return ServletUriComponentsBuilder.fromCurrentContextPath().path("/v1/files/content").queryParam("token", token)
                .build().toUri();
    }

    private static DocumentOverview overview(Documents.Overview o) {
        return new DocumentOverview(o.memberId(), o.upToDate(), o.total(), o.documents().stream().map(DocumentsController::document).toList());
    }

    private static FamilyDocumentDetail detail(Documents.Detail d) {
        Documents.CurrentVersion v = d.document().current();
        return new FamilyDocumentDetail(document(d.document()), d.document().type().reviewer(), d.visibleTo(),
                v == null ? null : new CurrentVersion(content(v.content()), v.approvedAt(), v.outcome()),
                d.history().stream().map(DocumentsController::request).toList(),
                d.signatures().stream().map(SignaturesController::signature).toList());
    }

    private static FamilyDocument document(Documents.Document d) {
        Documents.TypeInfo t = d.type();
        return new FamilyDocument(new FamilyDocumentType(t.id(), t.name(), t.explanation(), t.documentClass(), t.category(),
                t.validity(), t.mandatory(), t.requiresSignature(), t.answerKind()), d.status(), d.actionNeeded(), d.requested(), d.counts(),
                d.current() == null ? null : d.current().content().expiresOn(), request(d.openRequest()), request(d.lastRejected()),
                SignaturesController.signature(d.signature()));
    }

    private static FamilyChangeRequest request(Documents.Request r) {
        if (r == null) {
            return null;
        }
        return new FamilyChangeRequest(r.id(), r.memberId(), r.documentTypeId(), r.status(), r.submittedAt(),
                content(r.submitted()), content(r.result()), r.familyMessage(), r.resolvedAt());
    }

    private static DocumentContent content(Documents.Content c) {
        if (c == null) {
            return null;
        }
        return new DocumentContent(c.files().stream().map(f -> new DocumentFile(f.id(), f.name(), f.mimeType(), f.size())).toList(),
                c.expiresOn());
    }
}
