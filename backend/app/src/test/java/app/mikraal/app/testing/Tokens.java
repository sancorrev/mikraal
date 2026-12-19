package app.mikraal.app.testing;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.time.Instant;
import java.util.Date;
import java.util.List;

/** Test token issuer: acts as the identity provider in integration tests. */
public final class Tokens {

    public static final String ISSUER = "https://issuer.test/realms/mikraal";
    public static final String AUDIENCE = "mikraal-api";
    public static final RSAKey KEY;

    static {
        try {
            KEY = new RSAKeyGenerator(2048).keyID("test").generate();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private Tokens() {
    }

    public static String of(String subject, String sid) {
        return sign(subject, sid, ISSUER, AUDIENCE, Instant.now().plusSeconds(300));
    }

    /** With extra claims: email, email_verified, amr… */
    public static String with(String subject, String sid, java.util.Map<String, Object> extraClaims) {
        return sign(subject, sid, ISSUER, AUDIENCE, Instant.now().plusSeconds(300), extraClaims);
    }

    /** With second factor (amr otp), as the kraal signs in. */
    public static String withSecondFactor(String subject, String sid) {
        return with(subject, sid, java.util.Map.of("amr", List.of("pwd", "otp")));
    }

    public static String sign(String subject, String sid, String issuer, String audience, Instant expires) {
        return sign(subject, sid, issuer, audience, expires, java.util.Map.of());
    }

    public static String sign(String subject, String sid, String issuer, String audience, Instant expires,
                                java.util.Map<String, Object> extraClaims) {
        try {
            JWTClaimsSet.Builder b = new JWTClaimsSet.Builder()
                    .subject(subject).issuer(issuer).audience(List.of(audience))
                    .claim("sid", sid).issueTime(new Date()).expirationTime(Date.from(expires));
            extraClaims.forEach(b::claim);
            JWTClaimsSet claims = b.build();
            SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("test").build(), claims);
            jwt.sign(new RSASSASigner(KEY));
            return jwt.serialize();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
