package app.mikraal.platform.files;

import java.net.URI;
import java.time.Duration;

/**
 * S3-compatible file storage. Every key goes under the active group's prefix
 * ({@code groups/<tenant>/}): the group comes from the context, never from the caller. Signed URLs expire in
 * minutes (at most {@link #MAX_VALIDITY}).
 */
public interface FileStore {

    Duration MAX_VALIDITY = Duration.ofMinutes(15);

    void save(String key, byte[] content, String mimeType);

    byte[] read(String key);

    boolean exists(String key);

    void delete(String key);

    URI downloadUrl(String key, Duration validity);

    URI uploadUrl(String key, String mimeType, Duration validity);
}
