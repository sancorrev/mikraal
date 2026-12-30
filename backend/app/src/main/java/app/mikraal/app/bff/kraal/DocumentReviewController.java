package app.mikraal.app.bff.kraal;

import app.mikraal.groups.api.DocumentReview;
import app.mikraal.groups.api.Documents;
import app.mikraal.groups.api.Families;
import app.mikraal.platform.errors.BusinessError;
import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

/**
 * Package 05. Documents in the kraal web: document types, the change request inbox with the current version next to
 * the new one, requesting documents from the roster and a member's documentation block. Kraal API types of their own.
 * The rules and permissions live in the groups module.
 */
@RestController
class DocumentReviewController {

    record DocumentFile(UUID id, String name, String mimeType, long size) {
    }

    record DocumentContent(List<DocumentFile> files, LocalDate expiresOn) {
    }

    record AppliesTo(Boolean allSections, List<UUID> sectionIds) {
    }

    record DocumentType(UUID id, String key, String name, String explanation, String documentClass, String category,
                        AppliesTo appliesTo, String reviewer, boolean requiresSignature, String validity, boolean mandatory,
                        boolean archived, long version, String answerKind, Integer currentTextVersion) {
    }

    record DocumentTypes(List<DocumentType> types) {
    }

    record NewDocumentType(UUID id, String name, String explanation, String documentClass, String category,
                           AppliesTo appliesTo, String reviewer, Boolean requiresSignature, String validity, Boolean mandatory,
                           String answerKind) {
    }

    record DocumentTypeChange(String name, String explanation, AppliesTo appliesTo, String reviewer,
                              Boolean requiresSignature, String validity, Boolean mandatory, Boolean archived) {
    }

    record PersonName(String name, String surnames) {
    }

    record KraalChangeRequest(UUID id, String status, Instant submittedAt, PersonName submittedBy, DocumentContent submitted,
                              DocumentContent result, String familyMessage, Instant resolvedAt, UUID resolvedBy) {
    }

    record Section(UUID id, String name, String type) {
    }

    record MemberSummary(UUID id, String name, String surnames, Section section) {
    }

    record TypeSummary(UUID id, String name, String category) {
    }

    record ChangeRequestSummary(UUID id, String status, Instant submittedAt, MemberSummary member, TypeSummary documentType,
                                boolean replacesCurrent, String documentStatus) {
    }

    record ChangeRequestInbox(List<ChangeRequestSummary> changeRequests) {
    }

    record CurrentVersion(DocumentContent content, Instant approvedAt) {
    }

    record ChangeRequestReview(ChangeRequestSummary summary, KraalChangeRequest request, CurrentVersion current, long version) {
    }

    record ChangeRequestAdjustment(List<UUID> fileIds, LocalDate expiresOn, String familyMessage) {
    }

    record ChangeRequestRejection(String familyMessage) {
    }

    record NewDocumentRequest(UUID id, UUID documentTypeId, List<UUID> memberIds) {
    }

    record DocumentRequest(UUID id, UUID documentTypeId, List<UUID> memberIds, List<UUID> settledMemberIds, Instant requestedAt) {
    }

    record DocumentRequestTargets(List<UUID> memberIds) {
    }

    record DocumentRequestOption(UUID documentTypeId, String name, String documentClass, List<UUID> memberIds,
                                 List<UUID> settledMemberIds) {
    }

    record DocumentRequestOptions(List<DocumentRequestOption> options) {
    }

    record MemberDocumentType(UUID id, String name, String category, boolean mandatory) {
    }

    record MemberDocument(MemberDocumentType documentType, String status, boolean requested, boolean counts,
                          boolean pendingReview, UUID openRequestId, DocumentContent current, KraalSignature signature) {
    }

    record KraalSignature(UUID id, String answer, String capacity, PersonName signedBy, Instant signedAt, int textVersion,
                          String language, Boolean authorizationConfirmed) {
    }

    record MemberDocuments(UUID memberId, int upToDate, int total, List<MemberDocument> documents) {
    }

    record FileLink(URI url, Instant expiresAt) {
    }

    private final DocumentReview review;

    DocumentReviewController(DocumentReview review) {
        this.review = review;
    }

    @GetMapping(path = "/v1/kraal/document-types", produces = "application/json")
    DocumentTypes types(@RequestParam(required = false) Boolean archived) {
        return new DocumentTypes(review.types(Boolean.TRUE.equals(archived)).stream().map(DocumentReviewController::type).toList());
    }

    @PostMapping(path = "/v1/kraal/document-types", consumes = "application/json", produces = "application/json")
    DocumentType create(@RequestBody NewDocumentType t) {
        if (t == null || t.appliesTo() == null || t.appliesTo().allSections() == null || t.mandatory() == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return type(review.createType(new DocumentReview.NewType(t.id(), t.name(), t.explanation(), t.documentClass(),
                t.category(), t.appliesTo().allSections(), t.appliesTo().sectionIds(), t.reviewer(),
                Boolean.TRUE.equals(t.requiresSignature()), t.validity(), t.mandatory(), t.answerKind())));
    }

    @PatchMapping(path = "/v1/kraal/document-types/{id}", consumes = "application/json", produces = "application/json")
    DocumentType update(@PathVariable UUID id, @RequestBody DocumentTypeChange c) {
        if (c == null || (c.appliesTo() != null && c.appliesTo().allSections() == null)) {
            throw new BusinessError("invalid-request", 400);
        }
        return type(review.updateType(id, new DocumentReview.TypeChange(c.name(), c.explanation(),
                c.appliesTo() == null ? null : c.appliesTo().allSections(), c.appliesTo() == null ? null : c.appliesTo().sectionIds(),
                c.reviewer(), c.requiresSignature(), c.validity(), c.mandatory(), c.archived())));
    }

    @GetMapping(path = "/v1/kraal/change-requests", produces = "application/json")
    ChangeRequestInbox inbox(@RequestParam(required = false) String status) {
        return new ChangeRequestInbox(review.inbox(status).stream().map(DocumentReviewController::summary).toList());
    }

    @GetMapping(path = "/v1/kraal/change-requests/{id}", produces = "application/json")
    ChangeRequestReview detail(@PathVariable UUID id) {
        return review(review.review(id));
    }

    @PostMapping(path = "/v1/kraal/change-requests/{id}/approve", produces = "application/json")
    ChangeRequestReview approve(@PathVariable UUID id) {
        return review(review.approve(id));
    }

    @PostMapping(path = "/v1/kraal/change-requests/{id}/adjust", consumes = "application/json", produces = "application/json")
    ChangeRequestReview adjust(@PathVariable UUID id, @RequestBody ChangeRequestAdjustment a) {
        if (a == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return review(review.adjust(id, new DocumentReview.Adjustment(a.fileIds(), a.expiresOn(), a.familyMessage())));
    }

    @PostMapping(path = "/v1/kraal/change-requests/{id}/reject", consumes = "application/json", produces = "application/json")
    ChangeRequestReview reject(@PathVariable UUID id, @RequestBody ChangeRequestRejection r) {
        if (r == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return review(review.reject(id, r.familyMessage()));
    }

    @PostMapping(path = "/v1/kraal/document-requests", consumes = "application/json", produces = "application/json")
    DocumentRequest request(@RequestBody NewDocumentRequest r) {
        if (r == null) {
            throw new BusinessError("invalid-request", 400);
        }
        DocumentReview.DocumentRequest d = review.request(new DocumentReview.NewDocumentRequest(r.id(), r.documentTypeId(), r.memberIds()));
        return new DocumentRequest(d.id(), d.documentTypeId(), d.memberIds(), d.settledMemberIds(), d.requestedAt());
    }

    @PostMapping(path = "/v1/kraal/document-requests/options", consumes = "application/json", produces = "application/json")
    DocumentRequestOptions requestOptions(@RequestBody DocumentRequestTargets targets) {
        if (targets == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return new DocumentRequestOptions(review.requestOptions(targets.memberIds()).stream()
                .map(o -> new DocumentRequestOption(o.documentTypeId(), o.name(), o.documentClass(), o.memberIds(),
                        o.settledMemberIds())).toList());
    }

    @GetMapping(path = "/v1/kraal/members/{id}/documents", produces = "application/json")
    MemberDocuments memberDocuments(@PathVariable UUID id) {
        DocumentReview.MemberDocuments m = review.memberDocuments(id);
        return new MemberDocuments(m.memberId(), m.upToDate(), m.total(), m.documents().stream()
                .map(d -> new MemberDocument(new MemberDocumentType(d.type().id(), d.type().name(), d.type().category(),
                        d.type().mandatory()), d.status(), d.requested(), d.counts(), d.pendingReview(), d.openRequestId(),
                        content(d.current()), signature(d.signature())))
                .toList());
    }

    @GetMapping(path = "/v1/kraal/files/{id}/link", produces = "application/json")
    FileLink link(@PathVariable UUID id) {
        Documents.Link l = review.link(id);
        return new FileLink(url(l.token()), l.expiresAt());
    }

    // --- mapping ---

    /** The link to the common route that opens the file. It is a credential: never logged. */
    static URI url(String token) {
        return ServletUriComponentsBuilder.fromCurrentContextPath().path("/v1/files/content").queryParam("token", token)
                .build().toUri();
    }

    private static DocumentType type(Documents.TypeInfo t) {
        return new DocumentType(t.id(), t.key(), t.name(), t.explanation(), t.documentClass(), t.category(),
                new AppliesTo(t.sectionIds() == null, t.sectionIds()), t.reviewer(), t.requiresSignature(), t.validity(),
                t.mandatory(), t.archived(), t.version(), t.answerKind(), t.currentTextVersion());
    }

    private static KraalSignature signature(app.mikraal.groups.api.Signatures.Signature x) {
        if (x == null) {
            return null;
        }
        return new KraalSignature(x.id(), x.answer(), x.capacity(), new PersonName(x.signerName(), x.signerSurnames()),
                x.signedAt(), x.textVersion(), x.language(), x.authorizationConfirmed());
    }

    private static ChangeRequestSummary summary(DocumentReview.Summary s) {
        Families.Section sec = s.section();
        return new ChangeRequestSummary(s.id(), s.status(), s.submittedAt(),
                new MemberSummary(s.memberId(), s.memberName(), s.memberSurnames(),
                        sec == null ? null : new Section(sec.id(), sec.name(), sec.type())),
                new TypeSummary(s.documentTypeId(), s.documentTypeName(), s.category()), s.replacesCurrent(), s.documentStatus());
    }

    private static ChangeRequestReview review(DocumentReview.Review r) {
        Documents.Request q = r.request();
        DocumentReview.PersonName by = r.submittedBy();
        return new ChangeRequestReview(summary(r.summary()),
                new KraalChangeRequest(q.id(), q.status(), q.submittedAt(), by == null ? null : new PersonName(by.name(), by.surnames()),
                        content(q.submitted()), content(q.result()), q.familyMessage(), q.resolvedAt(), q.resolvedBy()),
                r.current() == null ? null : new CurrentVersion(content(r.current().content()), r.current().approvedAt()),
                r.version());
    }

    private static DocumentContent content(Documents.Content c) {
        if (c == null) {
            return null;
        }
        return new DocumentContent(c.files().stream().map(f -> new DocumentFile(f.id(), f.name(), f.mimeType(), f.size())).toList(),
                c.expiresOn());
    }
}
