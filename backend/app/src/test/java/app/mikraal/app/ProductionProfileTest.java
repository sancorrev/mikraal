package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.TestSetup;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.testing.TestDatabase;
import app.mikraal.platform.clock.AdjustableClock;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Outside the local profile the adjustable clock, its routes, the seed and the "bruno" client do not exist.
 * It starts with the "test" profile, which only adds the development master key.
 *
 * <p>Its context is closed at the end: as in production, its notifications queue runs by itself, on the same database, and
 * would send what the next test classes expect from theirs.
 */
@SpringBootTest(classes = MikraalApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "mikraal.events.dispatcher-enabled=false",
            "mikraal.encryption.local-master-key=bWlrcmFhbC1zb2xvLWRlc2Fycm9sbG8tbm8tdmFsZS0=",
            "mikraal.files.endpoint=http://localhost:1", "mikraal.files.bucket=x",
            "mikraal.files.access-key=x", "mikraal.files.secret-key=x",
            "mikraal.files.link-key=dGVzdC1vbmx5LWxpbmsta2V5LW9mLWF0LWxlYXN0LTMyLWJ5dGVz",
            "mikraal.email.smtp.host=localhost", "mikraal.email.sender=x@example.com",
            "mikraal.security.issuer=" + Tokens.ISSUER, "mikraal.security.audience=" + Tokens.AUDIENCE,
            "mikraal.security.jwks=http://localhost:1/unused",
            // The links of the emails and of the group's QR open the families app: it needs its address.
            "mikraal.web-session.family.origin=https://familias.example.com",
            // Production only starts with published terms, not with the DRAFT (D6).
            "mikraal.terms.version=2027-01",
            // Nor with the sample texts to sign marked BORRADOR (package 06, D6): a stand-in for the reviewed ones.
            "mikraal.groups.consents.samples=classpath:legal/reviewed-consents.yaml",
            // Nor with sample legal texts or terms of retention nobody has validated (package 14, D6).
            "mikraal.terms.legal-texts=classpath:legal/reviewed-legal-texts.yaml",
            "mikraal.privacy.draft=false"
        })
@ActiveProfiles("test")
@Import(TestSetup.class)
@DirtiesContext
class ProductionProfileTest {

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry r) {
        r.add("mikraal.db.url", TestDatabase::url);
        r.add("mikraal.permissions.openfga.url", IntegrationTest.OPENFGA::getHttpEndpoint);
        for (String m : new String[] {"platform", "access", "groups", "treasury", "activities"}) {
            r.add("mikraal.db." + m + ".user", () -> m + "_app");
            r.add("mikraal.db." + m + ".password", () -> m + "_app");
            r.add("mikraal.db." + m + ".owner-user", () -> m + "_owner");
            r.add("mikraal.db." + m + ".owner-password", () -> m + "_owner");
        }
    }

    @LocalServerPort
    int port;
    @Autowired
    Clock clock;
    @Autowired
    org.springframework.context.ApplicationContext context;

    @Test
    void the_clock_cannot_be_moved_and_its_route_does_not_exist() throws Exception {
        assertThat(clock).isNotInstanceOf(AdjustableClock.class);
        HttpClient http = HttpClient.newHttpClient();
        HttpResponse<String> withoutToken = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/v1/dev/clock"))
                .PUT(HttpRequest.BodyPublishers.ofString("{\"now\":\"2040-01-01T00:00:00Z\"}"))
                .header("Content-Type", "application/json").build(), HttpResponse.BodyHandlers.ofString());
        assertThat(withoutToken.statusCode()).isIn(401, 403);
        HttpResponse<String> withToken = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/v1/dev/clock"))
                .header("Authorization", "Bearer " + Tokens.of(UUID.randomUUID().toString(), "s")).GET().build(),
                HttpResponse.BodyHandlers.ofString());
        assertThat(withToken.statusCode()).isIn(403, 404);
    }

    @Test
    void there_is_no_seed_and_no_seeders() {
        assertThat(context.getBeansOfType(app.mikraal.platform.seed.Seeder.class)).isEmpty();
    }

    /** Package 11: outside local nothing pretends to have sent a push, and nobody can read them without a session. */
    @Test
    void there_is_no_local_push_adapter_and_its_route_does_not_exist() throws Exception {
        assertThat(context.getBeansOfType(app.mikraal.platform.push.LocalPushChannel.class)).isEmpty();
        assertThat(context.getBean("webPushChannel", app.mikraal.platform.push.PushChannel.class))
                .satisfies(c -> org.assertj.core.api.Assertions.assertThatThrownBy(() -> c.send(
                        new app.mikraal.platform.push.PushChannel.Push(UUID.randomUUID(),
                                new app.mikraal.platform.push.PushChannel.Subscription("https://fcm.googleapis.com/x", "k", "a"), "a", "b",
                                java.util.Map.of())))
                        .isInstanceOf(IllegalStateException.class));
        HttpClient http = HttpClient.newHttpClient();
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/v1/dev/pushes?endpoint=x"));
        assertThat(http.send(b.GET().build(), HttpResponse.BodyHandlers.ofString()).statusCode()).isIn(401, 403);
        assertThat(http.send(b.header("Authorization", "Bearer " + Tokens.of(UUID.randomUUID().toString(), "s")).GET().build(),
                HttpResponse.BodyHandlers.ofString()).statusCode()).isIn(403, 404);
    }

    @Test
    void the_bruno_client_exists_only_in_local_configuration() throws Exception {
        Path root = Path.of(System.getProperty("mikraal.root"));
        try (Stream<Path> files = Files.walk(root.resolve("backend/app/src/main/resources"))) {
            files.filter(Files::isRegularFile).forEach(f -> {
                try {
                    assertThat(Files.readString(f)).as(f.toString()).doesNotContainIgnoringCase("bruno");
                } catch (java.io.IOException e) {
                    throw new java.io.UncheckedIOException(e);
                }
            });
        }
        // The realm with the "bruno" client is only in infra/local, which is never deployed.
        assertThat(root.resolve("infra/local/keycloak/mikraal-realm.json")).exists();
    }
}
