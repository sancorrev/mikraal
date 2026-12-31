package app.mikraal.groups.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import app.mikraal.platform.language.Language;

/**
 * Package 14. The copy a person takes of their data: of one person or of the whole family in the active group, with what
 * the account may see at that moment. It is prepared apart, only that account can download it, and it stops working when it
 * expires or when the account loses a right it was made with.
 */
public interface DataExports {

    String PREPARING = "preparing";
    String READY = "ready";
    String FAILED = "failed";
    String EXPIRED = "expired";

    record Member(UUID id, String name, String surnames, boolean isMe) {
    }

    /** @param member null: the whole family */
    record DataExport(UUID id, Member member, String status, Instant requestedAt, Instant readyAt, Instant expiresAt, Long size,
                      Integer filesLeftOut) {
    }

    record File(String name, byte[] content) {
    }

    List<DataExport> mine();

    DataExport request(UUID id, UUID memberId, Language language);

    File open(UUID id);

    /** Prepares what is waiting in every group and deletes what has expired. Returns how many were prepared. */
    int work();
}
