package app.mikraal.app.testing;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.Network;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.images.builder.Transferable;
import org.testcontainers.utility.MountableFile;

/**
 * The local environment's Keycloak, with its realm file, mikraal's pages and Mailpit, in containers. The backend reaches its token and
 * revocation endpoints through a small proxy that counts, can fail on purpose and keeps what goes by, to check
 * afterwards that none of it is anywhere else.
 */
public final class LocalKeycloak {

    public static final String PASSWORD = "only-for-this-test-run";
    public static final String TOTP_SECRET = "only-for-this-test-totp";
    public static final String APP_SECRET = "only-for-this-test-app";
    public static final String KRAAL_SECRET = "only-for-this-test-kraal";
    public static final String BACKEND_SECRET = "only-for-this-test-backend";
    public static final String FAMILY = "http://localhost:3000";
    public static final String KRAAL = "http://localhost:3001";

    /** Until another email can be asked for on the page. */
    public static final int PAUSE_SECONDS = 3;

    private static final Network NETWORK = Network.newNetwork();
    private static final GenericContainer<?> MAIL = new GenericContainer<>("axllent/mailpit:v1.35.1")
            .withNetwork(NETWORK).withNetworkAliases("mailpit").withExposedPorts(8025).waitingFor(Wait.forHttp("/readyz").forPort(8025));
    private static final GenericContainer<?> KEYCLOAK = new GenericContainer<>("keycloak/keycloak:26.8.3")
            .withNetwork(NETWORK).withExposedPorts(8080).withCommand("start-dev", "--import-realm")
            .withEnv("SEED_PASSWORD", PASSWORD).withEnv("SEED_TOTP", TOTP_SECRET)
            .withEnv("KEYCLOAK_APP_SECRET", APP_SECRET).withEnv("KEYCLOAK_KRAAL_SECRET", KRAAL_SECRET)
            .withEnv("KEYCLOAK_BACKEND_SECRET", BACKEND_SECRET)
            .withEnv("KC_BOOTSTRAP_ADMIN_USERNAME", "admin").withEnv("KC_BOOTSTRAP_ADMIN_PASSWORD", PASSWORD)
            .withEnv("KC_FEATURES_DISABLED", "account,device-flow")
            // The same limits, with a pause that a test can wait for.
            .withEnv("KC_SPI_EMAIL_TEMPLATE__MIKRAAL__PAUSE_SECONDS", "1")
            .withEnv("KC_SPI_AUTHENTICATOR__MIKRAAL_CONFIRM_EMAIL__PAUSE_SECONDS", String.valueOf(PAUSE_SECONDS))
            .withCopyFileToContainer(MountableFile.forHostPath(System.getProperty("mikraal.keycloak-extension"), 0644),
                    "/opt/keycloak/providers/mikraal-keycloak.jar")
            .withCopyToContainer(Transferable.of(realm()), "/opt/keycloak/data/import/mikraal-realm.json")
            .waitingFor(Wait.forHttp("/realms/mikraal").forPort(8080).withStartupTimeout(Duration.ofMinutes(4)));
    private static final HttpClient HTTP = HttpClient.newHttpClient();
    private static final HttpServer PROXY;

    /** Bodies of every answer with tokens, as the backend got them. */
    public static final List<String> ANSWERS = new CopyOnWriteArrayList<>();
    /** Bodies of every request of the backend, to count them. */
    public static final List<String> REQUESTS = new CopyOnWriteArrayList<>();
    public static volatile boolean fail;
    public static volatile long delayMs;

    static {
        org.testcontainers.lifecycle.Startables.deepStart(MAIL, KEYCLOAK).join();
        try {
            PROXY = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        PROXY.setExecutor(Executors.newCachedThreadPool(r -> {
            Thread t = new Thread(r, "provider-proxy");
            t.setDaemon(true);
            return t;
        }));
        PROXY.createContext("/", LocalKeycloak::forward);
        PROXY.start();
    }

    private LocalKeycloak() {
    }

    /** The repository's realm, plus one person with a position but no second factor. */
    private static String realm() {
        try {
            String realm = Files.readString(Path.of(System.getProperty("mikraal.root"), "infra/local/keycloak/mikraal-realm.json"));
            tools.jackson.databind.json.JsonMapper json = tools.jackson.databind.json.JsonMapper.builder().build();
            tools.jackson.databind.node.ObjectNode n = (tools.jackson.databind.node.ObjectNode) json.readTree(realm);
            n.get("users").forEach(u -> {
                if (u.get("username").asString().startsWith("pablo.")) {
                    ((tools.jackson.databind.node.ArrayNode) u.get("credentials")).remove(1);
                }
            });
            return json.writeValueAsString(n);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public static String url() {
        return "http://localhost:" + KEYCLOAK.getMappedPort(8080);
    }

    public static String issuer() {
        return url() + "/realms/mikraal";
    }

    public static String oidc(String endpoint) {
        return issuer() + "/protocol/openid-connect/" + endpoint;
    }

    public static String throughProxy(String endpoint) {
        return "http://localhost:" + PROXY.getAddress().getPort() + "/realms/mikraal/protocol/openid-connect/" + endpoint;
    }

    public static String mailbox() {
        return "http://localhost:" + MAIL.getMappedPort(8025);
    }

    /** Everything Keycloak has written. */
    public static String logs() {
        return KEYCLOAK.getLogs();
    }

    /** A call to the realm's administration, for what a test cannot reach from outside. */
    public static HttpResponse<String> admin(String method, String path, String json) throws IOException, InterruptedException {
        String token = send(HttpRequest.newBuilder(URI.create(url() + "/realms/master/protocol/openid-connect/token"))
                .header("Content-Type", "application/x-www-form-urlencoded").POST(HttpRequest.BodyPublishers.ofString(
                        "grant_type=password&client_id=admin-cli&username=admin&password=" + PASSWORD))).body()
                .replaceAll(".*\"access_token\":\"([^\"]+)\".*", "$1");
        return send(HttpRequest.newBuilder(URI.create(url() + "/admin/realms/mikraal" + path))
                .header("Authorization", "Bearer " + token).header("Content-Type", "application/json")
                .method(method, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json)));
    }

    private static HttpResponse<String> send(HttpRequest.Builder r) throws IOException, InterruptedException {
        return HTTP.send(r.build(), HttpResponse.BodyHandlers.ofString());
    }

    public static long renewals() {
        return REQUESTS.stream().filter(r -> r.contains("grant_type=refresh_token")).count();
    }

    private static void forward(HttpExchange x) throws IOException {
        try (x) {
            byte[] body = x.getRequestBody().readAllBytes();
            REQUESTS.add(new String(body, StandardCharsets.UTF_8));
            if (delayMs > 0) {
                Thread.sleep(delayMs);
            }
            if (fail) {
                x.sendResponseHeaders(502, -1);
                return;
            }
            HttpResponse<byte[]> r = HTTP.send(HttpRequest.newBuilder(URI.create(url() + x.getRequestURI()))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .header("Authorization", x.getRequestHeaders().getFirst("Authorization"))
                    .POST(HttpRequest.BodyPublishers.ofByteArray(body)).build(), HttpResponse.BodyHandlers.ofByteArray());
            ANSWERS.add(new String(r.body(), StandardCharsets.UTF_8));
            x.getResponseHeaders().set("Content-Type", "application/json");
            x.sendResponseHeaders(r.statusCode(), r.body().length == 0 ? -1 : r.body().length);
            if (r.body().length > 0) {
                x.getResponseBody().write(r.body());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
