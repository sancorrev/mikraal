package app.mikraal.platform.encryption;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Optional;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * A random 256-bit secret only its holder has (a browser's session cookie). The server stores its {@link #hash()}, to
 * find the row, and what it {@link #seal}s with a key derived from it: a copy of the database alone neither gives the
 * secret nor opens what it protects.
 */
public final class OpaqueSecret {

    private static final SecureRandom RANDOM = new SecureRandom();
    /** 32 bytes in unpadded base64url. */
    private static final Pattern FORM = Pattern.compile("^[A-Za-z0-9_-]{43}$");

    private final String value;

    private OpaqueSecret(String value) {
        this.value = value;
    }

    public static OpaqueSecret random() {
        byte[] b = new byte[32];
        RANDOM.nextBytes(b);
        return new OpaqueSecret(Base64.getUrlEncoder().withoutPadding().encodeToString(b));
    }

    /** What a client sends; empty if it cannot be one of ours. */
    public static Optional<OpaqueSecret> of(String value) {
        return value != null && FORM.matcher(value).matches() ? Optional.of(new OpaqueSecret(value)) : Optional.empty();
    }

    /** The secret itself. Only for its holder: never stored or logged. */
    public String value() {
        return value;
    }

    public byte[] hash() {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.US_ASCII));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Encrypts for this secret. {@code purpose} is authenticated: a value moved to another column does not open. */
    public byte[] seal(String plaintext, String purpose) {
        return Aes.encrypt(key(), plaintext.getBytes(StandardCharsets.UTF_8), purpose);
    }

    public String open(byte[] sealed, String purpose) {
        try {
            return new String(Aes.decrypt(key(), sealed, purpose), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException e) {
            throw new UnreadableData();
        }
    }

    private byte[] key() {
        try {
            Mac m = Mac.getInstance("HmacSHA256");
            m.init(new SecretKeySpec(value.getBytes(StandardCharsets.US_ASCII), "HmacSHA256"));
            return m.doFinal("mikraal/opaque-secret/v1|key".getBytes(StandardCharsets.US_ASCII));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Never the secret. */
    @Override
    public String toString() {
        return "OpaqueSecret";
    }
}
