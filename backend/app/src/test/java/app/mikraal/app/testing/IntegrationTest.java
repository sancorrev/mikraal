package app.mikraal.app.testing;

import app.mikraal.app.MikraalApplication;
import app.mikraal.platform.testing.FakeMailProviders;
import app.mikraal.platform.testing.TestDatabase;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.UUID;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.openfga.OpenFGAContainer;

/**
 * Full backend in the local profile with real PostgreSQL and OpenFGA in containers, and the seed loaded at
 * startup. {@link Tokens} stands in for the identity provider.
 */
@SpringBootTest(classes = MikraalApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "mikraal.seed.enabled=true",
            "mikraal.events.dispatcher-enabled=false",
            // Tests move the clock past the start of the seeded rounds: only those about the turnover run it.
            "mikraal.groups.round-turnover.interval-ms=0",
            // The notifications queue only moves when a test asks for it (package 11).
            "mikraal.activities.notifications.interval-ms=0",
            "mikraal.activities.board.interval-ms=0",
            "mikraal.activities.offers.interval-ms=0",
            "mikraal.treasury.overdue.interval-ms=0",
            "mikraal.privacy.export.interval-ms=0",
            "mikraal.privacy.requests.interval-ms=0",
            "mikraal.privacy.account-deletion.interval-ms=0",
            "mikraal.email.mailbox.google.client-id=" + FakeMailProviders.CLIENT_ID,
            "mikraal.email.mailbox.google.client-secret=" + FakeMailProviders.CLIENT_SECRET,
            "mikraal.email.mailbox.microsoft.client-id=" + FakeMailProviders.CLIENT_ID,
            "mikraal.email.mailbox.microsoft.client-secret=" + FakeMailProviders.CLIENT_SECRET,
            "mikraal.files.create-bucket=true",
            "mikraal.files.access-key=test",
            "mikraal.files.secret-key=test-secret",
            "mikraal.security.issuer=" + Tokens.ISSUER,
            "mikraal.security.audience=" + Tokens.AUDIENCE,
            "mikraal.security.jwks=http://localhost:1/unused"
        })
@ActiveProfiles("local")
@Import(TestSetup.class)
public abstract class IntegrationTest {

    private static final String OPENFGA_IMAGE = "openfga/openfga:v1.23.1";

    /** In memory; the load test asks for PostgreSQL behind it, as in the local environment, so its figures count. */
    public static final OpenFGAContainer OPENFGA = Boolean.getBoolean("mikraal.test.openfga-on-postgres")
            ? openFgaOnPostgres() : new OpenFGAContainer(OPENFGA_IMAGE);

    private static OpenFGAContainer openFgaOnPostgres() {
        org.testcontainers.containers.Network network = org.testcontainers.containers.Network.newNetwork();
        new org.testcontainers.postgresql.PostgreSQLContainer("postgres:17-alpine").withDatabaseName("openfga")
                .withUsername("openfga").withPassword("openfga").withNetwork(network).withNetworkAliases("fga-db").start();
        java.util.Map<String, String> store = java.util.Map.of("OPENFGA_DATASTORE_ENGINE", "postgres",
                "OPENFGA_DATASTORE_URI", "postgres://openfga:openfga@fga-db:5432/openfga?sslmode=disable");
        new org.testcontainers.containers.GenericContainer<>(OPENFGA_IMAGE).withCommand("migrate").withNetwork(network).withEnv(store)
                .withStartupCheckStrategy(new org.testcontainers.containers.startupcheck.OneShotStartupCheckStrategy()).start();
        OpenFGAContainer r = new OpenFGAContainer(OPENFGA_IMAGE);
        r.withNetwork(network).withEnv(store);
        return r;
    }

    /** Real S3-compatible storage (package 05): signed upload URLs and the stored, encrypted documents. */
    public static final org.testcontainers.containers.GenericContainer<?> S3 =
            new org.testcontainers.containers.GenericContainer<>("rustfs/rustfs:1.0.7")
                    .withEnv("RUSTFS_ACCESS_KEY", "test")
                    .withEnv("RUSTFS_SECRET_KEY", "test-secret")
                    .withExposedPorts(9000)
                    .waitingFor(org.testcontainers.containers.wait.strategy.Wait.forListeningPort());

    /** Answers like Google and Microsoft (package 11). It is not them. */
    public static final FakeMailProviders MAIL = new FakeMailProviders();

    static {
        OPENFGA.start();
        S3.start();
    }

    public static String s3Url() {
        return "http://" + S3.getHost() + ":" + S3.getMappedPort(9000);
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry r) {
        r.add("mikraal.db.url", TestDatabase::url);
        r.add("mikraal.permissions.openfga.url", OPENFGA::getHttpEndpoint);
        r.add("mikraal.files.endpoint", IntegrationTest::s3Url);
        r.add("mikraal.files.public-endpoint", IntegrationTest::s3Url);
        for (String provider : new String[] {"google", "microsoft"}) {
            String p = "mikraal.email.mailbox." + provider + ".";
            r.add(p + "authorization-url", () -> MAIL.url("/" + provider + "/auth"));
            r.add(p + "token-url", () -> MAIL.url("/" + provider + "/token"));
            r.add(p + "api-url", () -> MAIL.url("/" + provider));
        }
        r.add("mikraal.email.mailbox.google.revocation-url", () -> MAIL.url("/google/revoke"));
    }

    @LocalServerPort
    protected int port;

    protected final HttpClient http = HttpClient.newHttpClient();

    protected HttpResponse<String> get(String path, String token) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).GET();
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    /** GET with headers: name, value pairs. */
    protected HttpResponse<String> get(String path, String token, String... headers) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).GET();
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        for (int i = 0; i < headers.length; i += 2) {
            b.header(headers[i], headers[i + 1]);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    protected HttpResponse<String> submit(String method, String path, String token, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .method(method, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json))
                .header("Content-Type", "application/json");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    /**
     * Checks that the response is a problem+json with the code at the top level, with no null or
     * nested fields, and returns the parsed body.
     */
    protected static tools.jackson.databind.JsonNode problem(HttpResponse<String> r, int status, String code) {
        org.assertj.core.api.Assertions.assertThat(r.statusCode()).isEqualTo(status);
        org.assertj.core.api.Assertions.assertThat(r.headers().firstValue("Content-Type")).hasValue("application/problem+json");
        tools.jackson.databind.JsonNode n = tools.jackson.databind.json.JsonMapper.builder().build().readTree(r.body());
        org.assertj.core.api.Assertions.assertThat(n.path("code").asString()).isEqualTo(code);
        org.assertj.core.api.Assertions.assertThat(n.path("status").asInt()).isEqualTo(status);
        org.assertj.core.api.Assertions.assertThat(r.body()).doesNotContain("\"properties\"").doesNotContain(":null");
        return n;
    }

    protected static String sid() {
        return UUID.randomUUID().toString();
    }
}
