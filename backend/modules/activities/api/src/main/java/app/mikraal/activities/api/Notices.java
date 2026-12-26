package app.mikraal.activities.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Package 11. The notice a scouter sends to the families of their section. In a single direction: no answers. The
 * permissions are checked here, not in the BFF.
 */
public interface Notices {

    record Section(UUID id, String name, String type) {
    }

    record Sender(String name, String surnames) {
    }

    /** A member the account received the notice for; {@code isMe} if it is the holder. */
    record Member(UUID id, String name, boolean isMe) {
    }

    record Received(UUID id, Section section, String text, Sender sender, Instant sentAt, boolean read, List<Member> members) {
    }

    record ReceivedPage(List<Received> notices, int unread, boolean hasMore) {
    }

    record NewNotice(UUID id, UUID sectionId, String text) {
    }

    /** {@code recipients}: accounts. {@code membersNotReached}: nobody with an account receives their notices. */
    record Audience(Section section, int families, int recipients, int membersNotReached) {
    }

    /** Totals only, never who. {@code delivered + undelivered + inProgress = recipients}. */
    record Sent(UUID id, Section section, String text, Sender sender, Instant sentAt, Audience audience, int delivered,
                int undelivered, int inProgress, int read) {
    }

    record SentPage(List<Sent> notices, boolean hasMore) {
    }

    // --- Family ---

    /** @param memberId only those about this member, or null @param before the last one of the previous page, or null */
    ReceivedPage received(UUID memberId, UUID before);

    Received received(UUID id);

    Received markRead(UUID id);

    // --- Kraal ---

    /** The sections the account can send to now; {@code Forbidden} if none. */
    List<Audience> audiences();

    Sent send(NewNotice notice);

    SentPage sentBefore(UUID before);

    Sent sent(UUID id);
}
