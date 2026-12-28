package app.mikraal.platform.push;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.Signature;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import tools.jackson.databind.json.JsonMapper;

/**
 * RFC 8292: who sends the push. The public key is also the one the app subscribes with, so changing the pair means that
 * every browser has to subscribe again. The private one arrives from the environment's secrets.
 */
public final class Vapid {

    /** At most 24 hours (RFC 8292). */
    private static final Duration VALID = Duration.ofHours(12);

    private final String publicKey;
    private final ECPrivateKey privateKey;
    private final String subject;
    private final JsonMapper json;

    /** @param subject how the push service can reach whoever runs this: {@code mailto:} or {@code https:} */
    public Vapid(String publicKey, String privateKey, String subject, JsonMapper json) {
        if (!subject.startsWith("mailto:") && !subject.startsWith("https://")) {
            throw new IllegalStateException("mikraal.push.vapid.subject has to be mailto: or https:");
        }
        this.publicKey = publicKey;
        this.subject = subject;
        this.json = json;
        try {
            this.privateKey = P256.privateKey(P256.decode(privateKey));
            byte[] probe = "mikraal".getBytes(StandardCharsets.US_ASCII);
            Signature s = Signature.getInstance("SHA256withECDSA");
            ECPublicKey pub = P256.publicKey(P256.decode(publicKey));
            s.initVerify(pub);
            s.update(probe);
            if (!s.verify(sign("SHA256withECDSA", probe))) {
                throw new IllegalStateException("The two VAPID keys are not a pair");
            }
        } catch (IllegalArgumentException | GeneralSecurityException e) {
            // Without the cause: it could carry part of the key.
            throw new IllegalStateException("The VAPID keys are not valid");
        }
    }

    /** The {@code Authorization} header, only good for that push service. */
    String authorization(URI endpoint, Instant now) {
        Map<String, Object> claims = new LinkedHashMap<>();
        claims.put("aud", endpoint.getScheme() + "://" + endpoint.getHost());
        claims.put("exp", now.plus(VALID).getEpochSecond());
        claims.put("sub", subject);
        String unsigned = part(Map.of("typ", "JWT", "alg", "ES256")) + "." + part(claims);
        try {
            byte[] signature = sign("SHA256withECDSAinP1363Format", unsigned.getBytes(StandardCharsets.US_ASCII));
            return "vapid t=" + unsigned + "." + P256.encode(signature) + ", k=" + publicKey;
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Could not sign for the push service", e);
        }
    }

    private byte[] sign(String algorithm, byte[] data) throws GeneralSecurityException {
        Signature s = Signature.getInstance(algorithm);
        s.initSign(privateKey);
        s.update(data);
        return s.sign();
    }

    private String part(Map<String, ?> m) {
        return P256.encode(json.writeValueAsString(m).getBytes(StandardCharsets.UTF_8));
    }
}
