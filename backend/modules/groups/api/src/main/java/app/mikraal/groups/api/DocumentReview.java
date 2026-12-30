package app.mikraal.groups.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Package 05. The kraal web's side of documents: the catalog of types, the inbox of change requests and requesting
 * documents from the roster. Each request goes to the reviewer its type named when it was sent; the secretary never
 * sees medical documents. What someone cannot review answers 404, also with the direct link.
 */
public interface DocumentReview {

    record Summary(UUID id, String status, Instant submittedAt, UUID memberId, String memberName,
                   String memberSurnames, Families.Section section, UUID documentTypeId, String documentTypeName,
                   String category, boolean replacesCurrent, String documentStatus) {
    }

    record PersonName(String name, String surnames) {
    }

    record Review(Summary summary, Documents.Request request, PersonName submittedBy,
                  Documents.CurrentVersion current, long version) {
    }

    record NewType(UUID id, String name, String explanation, String documentClass, String category,
                   boolean allSections, List<UUID> sectionIds, String reviewer, boolean requiresSignature,
                   String validity, boolean mandatory, String answerKind) {
    }

    /** Only the non-null fields change. */
    record TypeChange(String name, String explanation, Boolean allSections, List<UUID> sectionIds, String reviewer,
                      Boolean requiresSignature, String validity, Boolean mandatory, Boolean archived) {
    }

    record Adjustment(List<UUID> fileIds, LocalDate expiresOn, String familyMessage) {
    }

    record NewDocumentRequest(UUID id, UUID documentTypeId, List<UUID> memberIds) {
    }

    /** {@code memberIds}: those asked. {@code settledMemberIds}: not asked, they have it up to date or in review. */
    record DocumentRequest(UUID id, UUID documentTypeId, List<UUID> memberIds, List<UUID> settledMemberIds, Instant requestedAt) {
    }

    /** {@code memberIds}: those who need it. {@code settledMemberIds}: those who have it up to date or in review. */
    record RequestOption(UUID documentTypeId, String name, String documentClass, List<UUID> memberIds, List<UUID> settledMemberIds) {
    }

    /** {@code current} and {@code openRequestId} only for whoever reviews that document. */
    record MemberDocument(Documents.TypeInfo type, String status, boolean requested, boolean counts,
                          boolean pendingReview, UUID openRequestId, Documents.Content current,
                          Signatures.Signature signature) {
    }

    /** Package 06. The wordings of a text in one language; {@code adult} and {@code onBehalf} may be missing. */
    record Wordings(String language, String guardian, String adult, String onBehalf) {
    }

    record NewText(UUID id, boolean requiresNewSignature, List<Wordings> texts) {
    }

    record TextVersion(UUID id, UUID documentTypeId, int version, boolean requiresNewSignature, Instant publishedAt,
                       List<Wordings> texts) {
    }

    record MemberDocuments(UUID memberId, int upToDate, int total, List<MemberDocument> documents) {
    }

    List<Documents.TypeInfo> types(boolean archived);

    Documents.TypeInfo createType(NewType type);

    Documents.TypeInfo updateType(UUID id, TypeChange change);

    List<Summary> inbox(String status);

    Review review(UUID id);

    Review approve(UUID id);

    Review adjust(UUID id, Adjustment adjustment);

    Review reject(UUID id, String familyMessage);

    /** What the person can ask of all those members at once, by name. 404 {@code not-found} if they cannot see one. */
    List<RequestOption> requestOptions(List<UUID> memberIds);

    /** All or nothing for the permission; whoever does not need it is not asked. */
    DocumentRequest request(NewDocumentRequest request);

    MemberDocuments memberDocuments(UUID memberId);

    Documents.Link link(UUID fileId);

    /** Package 06. Publishes a new version of a read-and-sign text; a published text never changes. */
    TextVersion publishText(UUID documentTypeId, NewText text);

    /** Package 06. Most recent first. */
    List<TextVersion> textVersions(UUID documentTypeId);
}
