package app.mikraal.groups.api;

import app.mikraal.platform.language.Language;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Package 07. The health record of a member: what the family writes, kept and shown as written.
 *
 * <p>Who sees it: the holder, a guardian with the right to view the record, the coordination of the member's section
 * and the group coordination (relation {@code view_health}). Never the secretary, the treasurer or a scouter without a
 * position. Every opening is audited before anything is shown, with the person and the position; if the audit fails,
 * nothing is shown. Denied attempts are audited too.
 *
 * <p>Each submission is a change request, reviewed by the section coordination. The content is stored encrypted with
 * the group and round key; it never appears in events, logs, emails or error messages (events carry identifiers only).
 * «No» and «unanswered» are different answers.
 */
public interface HealthRecords {

    /** The answer that opens each block. */
    String YES = "yes";
    String NO = "no";
    String UNANSWERED = "unanswered";

    /** Kinds of the group's extra fields. */
    String TEXT = "text";
    String YES_NO = "yes-no";

    record Allergy(String what, String reaction, String action) {
    }

    record Medicine(String name, String dose, String schedule, Boolean carriesIt) {
    }

    record Allergies(String answer, List<Allergy> items) {
    }

    record Medication(String answer, List<Medicine> items) {
    }

    /** A block with a yes-no question and, only with «yes», the details. */
    record Block(String answer, String details) {
    }

    record Contact(String name, String phone, String relationship) {
    }

    /** Answer to an extra field: {@code answer} for a yes-no field, {@code text} for a text field. */
    record ExtraAnswer(UUID fieldId, String answer, String text) {
    }

    record Content(Allergies allergies, Medication medication, Block diet, Block conditions, Block observations,
                   List<Contact> emergencyContacts, List<ExtraAnswer> extraFields) {
    }

    record Field(UUID id, String label, String kind) {
    }

    record Form(List<Field> fields) {
    }

    /** The declaration the family signs on sending: that the data is correct. */
    record Declaration(String version, String language, String wording, String text, String sha256) {
    }

    /** A submission. The declaration fields identify the exact text shown; {@code appVersion} comes from the client. */
    record NewChange(UUID id, Content content, String declarationVersion, String language, String wording, String sha256,
                     String appVersion) {
    }

    record Version(Content content, Instant reviewedAt, String outcome, DocumentReview.PersonName reviewedBy) {
    }

    /**
     * A change request. {@code current} is the approved version it would replace; {@code changes}, the fields that
     * differ: for the kraal, from the approved version; for an adjusted one, between what was sent and what was kept.
     */
    record Change(UUID id, String status, UUID memberId, String memberName, String memberSurnames,
                  Families.Section section, Instant submittedAt, DocumentReview.PersonName submittedBy, String capacity,
                  Content submitted, Content current, List<String> changes, Content result, String familyMessage,
                  Instant resolvedAt, DocumentReview.PersonName resolvedBy, boolean canResolve) {
    }

    record SuggestedContact(String name, String surnames, String relationship) {
    }

    /** For the family. {@code unreadable}: the round key was destroyed and the earlier content is gone. */
    record FamilyRecord(UUID memberId, Version approved, Change pendingChange, Change lastResolution, Form form,
                        List<SuggestedContact> suggestedContacts, Declaration declaration, boolean canSubmit,
                        boolean unreadable) {
    }

    /**
     * For the kraal: the approved version and, if there is one, the notice of a change under review. {@code unreadable}:
     * the round key of the approved version was destroyed.
     */
    record KraalRecord(UUID memberId, Version approved, UUID pendingChangeId, Instant pendingSubmittedAt, Form form,
                       boolean unreadable) {
    }

    /** An opening by the kraal, as the family sees it. */
    record Access(Instant at, String name, String surnames, String position) {
    }

    record ChangeSummary(UUID id, Instant submittedAt, UUID memberId, String memberName, String memberSurnames,
                         Families.Section section) {
    }

    // --- family ---

    /** A child's record, for a guardian with the view right. Audited. */
    FamilyRecord record(UUID memberId, Language language);

    /** My own record, as holder. Audited. */
    FamilyRecord myRecord(Language language);

    /** Sends a child's record. Requires the documents and view rights. Idempotent by id. */
    Change submit(UUID memberId, NewChange change);

    /** Sends my own record, as holder. */
    Change submitMine(NewChange change);

    /** Openings of a child's record by the kraal, newest first. */
    List<Access> accesses(UUID memberId);

    List<Access> myAccesses();

    // --- kraal ---

    /** Opens a member's record in the kraal. Audited; a denied attempt is audited too. */
    KraalRecord kraalRecord(UUID memberId);

    /**
     * Package 12. Whether each of those members has a record with something in it, never what: nothing is opened. Whoever
     * the account cannot open is left out, so it does not even learn whether there is one.
     */
    Map<UUID, Boolean> filled(Collection<UUID> members);

    /** Changes to review: only who and when, never the content. */
    List<ChangeSummary> inbox();

    /** A change next to the approved version. Audited like an opening. */
    Change change(UUID id);

    Change approve(UUID id);

    Change adjust(UUID id, Content content, String familyMessage);

    Change reject(UUID id, String familyMessage);

    /** The group's extra fields. */
    Form form();

    /** Replaces the group's extra fields: at most 5. The group coordination. */
    Form changeForm(Form form);
}
