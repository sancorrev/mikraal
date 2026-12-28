package app.mikraal.activities.api;

import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Package 11. The group's board: what the group coordination publishes for everyone or for some sections, pinned until
 * its date passes by the group's clock. The permissions are checked here, not in the BFF.
 */
public interface Announcements {

    String DRAFT = "draft";
    String SCHEDULED = "scheduled";
    String PUBLISHED = "published";
    String WITHDRAWN = "withdrawn";

    record Attachment(UUID id, String name, String mimeType, long size) {
    }

    /** {@code startsAt} and {@code endsAt} are null if it has no time: it is for the whole day. */
    record CalendarEntry(String title, LocalDate date, Instant startsAt, Instant endsAt, String timeZone, String place) {
    }

    // --- Family ---

    /** @param version of its content: what a confirmation refers to */
    record Shown(UUID id, int version, String title, String text, boolean allSections, List<Notices.Section> sections,
                 LocalDate date, boolean pinned, Instant publishedAt, CalendarEntry calendar, List<Attachment> attachments,
                 List<Notices.Member> members, boolean read, boolean confirmationRequested, Instant confirmedAt,
                 boolean changedSinceConfirmed) {
    }

    record Board(List<Shown> pinned, List<Shown> earlier, int unread, boolean hasMore) {
    }

    /** @param memberId only what is for this member, or null @param before the last one of the previous page, or null */
    Board board(UUID memberId, UUID before);

    Shown view(UUID id);

    Shown markRead(UUID id);

    Shown confirm(UUID id, int version);

    Link familyLink(UUID id, UUID fileId);

    // --- Kraal ---

    record Content(String title, String text, boolean allSections, List<UUID> sectionIds, LocalDate date, LocalTime startTime,
                   LocalTime endTime, String place, boolean requestConfirmation, LocalDate reminderOn, List<UUID> fileIds) {
    }

    /** @param publishAt by the group's clock */
    record Managed(UUID id, long version, String status, Content content, List<Notices.Section> sections, boolean pinned,
                   Instant reminderSentAt, LocalDateTime publishAt, Instant publishedAt, Instant withdrawnAt,
                   Notices.Sender author, List<Attachment> attachments) {
    }

    /** Whom the account can write for: the whole group, or only those sections. */
    record WritesFor(boolean allSections, List<Notices.Section> sections) {
    }

    /** Only the ones the account can write: whoever coordinates a section does not see what is for others too. */
    record ManagedPage(List<Managed> announcements, boolean hasMore, WritesFor writesFor) {
    }

    record Audience(int families, int recipients, int membersNotReached) {
    }

    /** In totals: who read it is not told. */
    record FollowUp(int delivered, int undelivered, int inProgress, int read, int confirmed) {
    }

    record Confirmation(Notices.Sender person, Instant confirmedAt, boolean changedSince) {
    }

    record Detail(Managed announcement, Audience audience, FollowUp followUp, List<Confirmation> confirmations) {
    }

    ManagedPage list(String status, UUID before);

    Detail detail(UUID id);

    Managed create(UUID id, Content content);

    Managed edit(UUID id, long version, Content content);

    /** @param publishAt by the group's clock, or null for now */
    Managed publish(UUID id, long version, LocalDateTime publishAt);

    Managed withdraw(UUID id);

    Link kraalLink(UUID id, UUID fileId);

    // --- Files ---

    record Upload(UUID id, URI uploadUrl, Map<String, String> headers, Instant expiresAt) {
    }

    /** {@code token}: opens the file on its own for a few minutes. Never logged. */
    record Link(String token, Instant expiresAt) {
    }

    record Opened(byte[] content, String mimeType, String name) {
    }

    Upload startUpload(UUID id, String mimeType, long size, String name);

    /**
     * Empty if the token is not of an attachment: it may be of a document. {@code link-expired} if the account can no
     * longer open it.
     */
    java.util.Optional<Opened> open(String token);
}
