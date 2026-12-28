package app.mikraal.groups.api;

import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Package 05. The family's side of documents: what each member has to deliver in the open round, uploading pages
 * and delivering them as a change request. Documentation is never edited directly. The state of a document is
 * computed in the group's time zone and never stored.
 */
public interface Documents {

    /** Computed document states. */
    String MISSING = "missing";
    String IN_REVIEW = "in-review";
    String UP_TO_DATE = "up-to-date";
    String EXPIRING_SOON = "expiring-soon";
    String EXPIRED = "expired";

    record FileInfo(UUID id, String name, String mimeType, long size) {
    }

    record Content(List<FileInfo> files, LocalDate expiresOn) {
    }

    record TypeInfo(UUID id, String key, String name, String explanation, String documentClass, String category,
                    List<UUID> sectionIds, String reviewer, boolean requiresSignature, String validity,
                    boolean mandatory, boolean archived, long version, String answerKind, Integer currentTextVersion) {
    }

    /** A change request. {@code submittedBy} (the person who sent it) is only filled for the kraal. */
    record Request(UUID id, UUID memberId, UUID documentTypeId, String status, Instant submittedAt, Content submitted,
                   Content result, String familyMessage, Instant resolvedAt, UUID resolvedBy, UUID submittedBy) {
    }

    /** The approved version, current until another one is approved. */
    record CurrentVersion(UUID id, Content content, Instant approvedAt, String outcome) {
    }

    /** {@code signature}: for read-and-sign types (package 06), the signature that counts in the round. */
    record Document(TypeInfo type, String status, boolean actionNeeded, boolean requested, boolean counts,
                    CurrentVersion current, Request openRequest, Request lastRejected, Signatures.Signature signature) {
    }

    record Overview(UUID memberId, int upToDate, int total, List<Document> documents) {
    }

    /** @param yours those the account has to deliver or sign itself, by its rights: the same as in the family home */
    record Count(int upToDate, int total, int yours) {
    }

    /** {@code signatures}: for read-and-sign types, every signature, also of earlier rounds, most recent first. */
    record Detail(Document document, List<String> visibleTo, List<Request> history, List<Signatures.Signature> signatures) {
    }

    record NewUpload(UUID id, UUID memberId, UUID documentTypeId, String mimeType, long size, String name) {
    }

    record Upload(UUID id, URI uploadUrl, Map<String, String> headers, Instant expiresAt) {
    }

    record NewRequest(UUID id, UUID memberId, UUID documentTypeId, List<UUID> fileIds, LocalDate expiresOn) {
    }

    /** A short-lived link token. It is a credential: never log it. */
    record Link(String token, Instant expiresAt) {
    }

    /**
     * How the documents of every child of the account are, by member, in a single read: the same numbers as
     * {@link #childDocuments}. Those whose record it cannot view are missing, and so are those no longer in the group.
     */
    Map<UUID, Count> childrenCounts();

    Overview childDocuments(UUID memberId);

    Detail childDocument(UUID memberId, UUID documentTypeId);

    Overview myDocuments();

    Detail myDocument(UUID documentTypeId);

    Upload startUpload(NewUpload upload);

    Request submit(NewRequest request);

    Request withdraw(UUID changeRequestId);

    Link link(UUID fileId);
}
