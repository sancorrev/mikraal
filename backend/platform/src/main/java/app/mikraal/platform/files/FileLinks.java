package app.mikraal.platform.files;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Short-lived links to open a file without a token, signed by the server (HMAC-SHA256). The link carries the
 * file, the group and the account that asked for it, and expires in minutes (at most {@link FileStore#MAX_VALIDITY}).
 * It is issued only after the module checks the permission from the validated session, so the group inside it
 * never comes from the client. The module checks the permission again when the link is opened.
 *
 * <p>Links are credentials: they are never logged.
 */
public class FileLinks {

    public record Claims(UUID fileId, UUID tenantId, UUID accountId, Instant expiresAt) {
    }

    private static final int PAYLOAD = 16 * 3 + 8;

    private final byte[] key;
    private final Clock clock;

    public FileLinks(byte[] key, Clock clock) {
        if (key == null || key.length < 32) {
            throw new IllegalArgumentException("The file link key needs at least 32 bytes");
        }
        this.key = key.clone();
        this.clock = clock;
    }

    public Claims issue(UUID fileId, UUID tenantId, UUID accountId, Duration validity) {
        if (validity.isNegative() || validity.isZero()) {
            throw new IllegalArgumentException("Invalid validity");
        }
        Duration v = validity.compareTo(FileStore.MAX_VALIDITY) > 0 ? FileStore.MAX_VALIDITY : validity;
        return new Claims(fileId, tenantId, accountId, clock.instant().plus(v).truncatedTo(java.time.temporal.ChronoUnit.SECONDS));
    }

    public String token(Claims c) {
        byte[] payload = ByteBuffer.allocate(PAYLOAD)
                .putLong(c.fileId().getMostSignificantBits()).putLong(c.fileId().getLeastSignificantBits())
                .putLong(c.tenantId().getMostSignificantBits()).putLong(c.tenantId().getLeastSignificantBits())
                .putLong(c.accountId().getMostSignificantBits()).putLong(c.accountId().getLeastSignificantBits())
                .putLong(c.expiresAt().getEpochSecond()).array();
        Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
        return b64.encodeToString(payload) + "." + b64.encodeToString(mac(payload));
    }

    /** Empty if altered, malformed or expired. */
    public Optional<Claims> verify(String token) {
        if (token == null || token.length() > 400) {
            return Optional.empty();
        }
        int dot = token.indexOf('.');
        if (dot < 0) {
            return Optional.empty();
        }
        byte[] payload;
        byte[] signature;
        try {
            payload = Base64.getUrlDecoder().decode(token.substring(0, dot));
            signature = Base64.getUrlDecoder().decode(token.substring(dot + 1));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
        if (payload.length != PAYLOAD || !MessageDigest.isEqual(mac(payload), signature)) {
            return Optional.empty();
        }
        ByteBuffer b = ByteBuffer.wrap(payload);
        Claims c = new Claims(new UUID(b.getLong(), b.getLong()), new UUID(b.getLong(), b.getLong()),
                new UUID(b.getLong(), b.getLong()), Instant.ofEpochSecond(b.getLong()));
        if (!clock.instant().isBefore(c.expiresAt())) {
            return Optional.empty();
        }
        return Optional.of(c);
    }

    private byte[] mac(byte[] payload) {
        try {
            Mac m = Mac.getInstance("HmacSHA256");
            m.init(new SecretKeySpec(key, "HmacSHA256"));
            m.update("mikraal/file-link/v1|".getBytes(StandardCharsets.UTF_8));
            return m.doFinal(payload);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
