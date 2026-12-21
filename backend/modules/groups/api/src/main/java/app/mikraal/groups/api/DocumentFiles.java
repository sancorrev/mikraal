package app.mikraal.groups.api;

/**
 * Package 05. Opening a file with a short-lived link, and deleting the uploads that never reached a change request.
 */
public interface DocumentFiles {

    record Opened(byte[] content, String mimeType, String name) {
    }

    /** Throws {@code link-expired} if the link expired, was altered or the account can no longer open it. */
    Opened open(String token);

    /** Deletes the uploads older than 24 hours that no change request names. Returns how many. Idempotent. */
    int purgeUnsent();
}
