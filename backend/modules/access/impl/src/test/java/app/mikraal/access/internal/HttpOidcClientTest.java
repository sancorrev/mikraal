package app.mikraal.access.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/** What a real provider would not send: a signed ID token that does not say when the person identified themselves. */
class HttpOidcClientTest {

    static final String ISSUER = "https://provider.example";

    HttpServer server;
    RSAKey key;
    HttpOidcClient client;
    volatile String idToken;
    OidcClient.Registration web = new OidcClient.Registration("web", "made-up", URI.create("https://web.example/v1/session/callback"));

    @BeforeEach
    void provider() throws Exception {
        key = new RSAKeyGenerator(2048).keyID("k").generate();
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", x -> {
            String body = x.getRequestURI().getPath().equals("/keys") ? new JWKSet(key.toPublicJWK()).toString()
                    : "{\"access_token\":\"a\",\"refresh_token\":\"r\",\"expires_in\":300,\"id_token\":\"" + idToken + "\"}";
            byte[] b = body.getBytes(StandardCharsets.UTF_8);
            x.sendResponseHeaders(200, b.length);
            x.getResponseBody().write(b);
            x.close();
        });
        server.start();
        URI base = URI.create("http://localhost:" + server.getAddress().getPort());
        client = new HttpOidcClient(new HttpOidcClient.Endpoints(ISSUER, base.resolve("/auth"), base.resolve("/token"),
                base.resolve("/revoke"), base.resolve("/keys")), JsonMapper.builder().build());
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    OidcClient.SignedIn exchange(Instant authTime) throws Exception {
        Instant now = Instant.now();
        JWTClaimsSet.Builder c = new JWTClaimsSet.Builder().issuer(ISSUER).audience("web").subject("s").claim("sid", "x")
                .claim("nonce", "n").issueTime(Date.from(now)).expirationTime(Date.from(now.plusSeconds(60)));
        if (authTime != null) {
            c.claim("auth_time", authTime.getEpochSecond());
        }
        SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("k").build(), c.build());
        jwt.sign(new RSASSASigner(key));
        idToken = jwt.serialize();
        return client.exchange(web, "code", "verifier", "n");
    }

    @Test
    void it_says_how_long_ago_the_person_identified_themselves() throws Exception {
        assertThat(exchange(Instant.now().minusSeconds(600)).identifiedAgo()).isBetween(Duration.ofSeconds(599), Duration.ofSeconds(601));
    }

    @Test
    void an_id_token_that_does_not_say_it_is_rejected() {
        assertThatThrownBy(() -> exchange(null)).isInstanceOf(OidcClient.Rejected.class);
    }
}
