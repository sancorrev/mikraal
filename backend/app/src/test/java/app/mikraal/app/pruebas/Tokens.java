package app.mikraal.app.pruebas;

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

/** Emisor de tokens de prueba: hace de proveedor de identidad en las pruebas de integración. */
public final class Tokens {

    public static final String EMISOR = "https://emisor.prueba/realms/mikraal";
    public static final String AUDIENCIA = "mikraal-api";
    public static final RSAKey CLAVE;

    static {
        try {
            CLAVE = new RSAKeyGenerator(2048).keyID("prueba").generate();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private Tokens() {
    }

    public static String de(String sujeto, String sid) {
        return firmar(sujeto, sid, EMISOR, AUDIENCIA, Instant.now().plusSeconds(300));
    }

    /** Con reclamaciones adicionales: email, email_verified, amr… */
    public static String con(String sujeto, String sid, java.util.Map<String, Object> reclamaciones) {
        return firmar(sujeto, sid, EMISOR, AUDIENCIA, Instant.now().plusSeconds(300), reclamaciones);
    }

    /** Con segundo paso (amr otp), como entra el kraal. */
    public static String conSegundoPaso(String sujeto, String sid) {
        return con(sujeto, sid, java.util.Map.of("amr", List.of("pwd", "otp")));
    }

    public static String firmar(String sujeto, String sid, String emisor, String audiencia, Instant caduca) {
        return firmar(sujeto, sid, emisor, audiencia, caduca, java.util.Map.of());
    }

    public static String firmar(String sujeto, String sid, String emisor, String audiencia, Instant caduca,
                                java.util.Map<String, Object> reclamaciones) {
        try {
            JWTClaimsSet.Builder b = new JWTClaimsSet.Builder()
                    .subject(sujeto).issuer(emisor).audience(List.of(audiencia))
                    .claim("sid", sid).issueTime(new Date()).expirationTime(Date.from(caduca));
            reclamaciones.forEach(b::claim);
            JWTClaimsSet claims = b.build();
            SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("prueba").build(), claims);
            jwt.sign(new RSASSASigner(CLAVE));
            return jwt.serialize();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
