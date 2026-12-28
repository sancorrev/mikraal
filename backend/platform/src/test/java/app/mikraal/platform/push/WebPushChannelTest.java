package app.mikraal.platform.push;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.push.PushChannel.Push;
import app.mikraal.platform.push.PushChannel.Result;
import app.mikraal.platform.push.PushChannel.Subscription;
import app.mikraal.platform.testing.FakeBrowser;
import com.sun.net.httpserver.HttpServer;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.Signature;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Package 11: Web Push against a simulated push service. It has never been run against a real one. */
class WebPushChannelTest {

    /** The example keys of RFC 8292 are not published; these are the sender's of RFC 8291, good for any signature. */
    static final String VAPID_PRIVATE = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";
    static final String VAPID_PUBLIC = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
    static final Instant NOW = Instant.parse("2026-12-28T10:00:00Z");
    static final JsonMapper JSON = JsonMapper.builder().build();

    record Received(String path, Map<String, List<String>> headers, byte[] body) {
        String header(String name) {
            return headers.entrySet().stream().filter(e -> e.getKey().equalsIgnoreCase(name)).findFirst().orElseThrow().getValue().get(0);
        }
    }

    HttpServer server;
    volatile int status = 201;
    final List<Received> received = new CopyOnWriteArrayList<>();
    final FakeBrowser browser = new FakeBrowser();

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", x -> {
            received.add(new Received(x.getRequestURI().toString(), Map.copyOf(x.getRequestHeaders()), x.getRequestBody().readAllBytes()));
            if (status >= 300 && status < 400) {
                x.getResponseHeaders().add("Location", "/internal");
            }
            byte[] answer = "secret-of-the-service".getBytes(StandardCharsets.UTF_8);
            x.sendResponseHeaders(status, answer.length);
            x.getResponseBody().write(answer);
            x.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    WebPushChannel channel() {
        return new WebPushChannel(PushEndpointsTest.ALLOWED, new Vapid(VAPID_PUBLIC, VAPID_PRIVATE, "mailto:push@example.com", JSON),
                JSON, Clock.fixed(NOW, ZoneOffset.UTC),
                e -> URI.create("http://localhost:" + server.getAddress().getPort() + e.getRawPath()));
    }

    Push push(String endpoint) {
        return new Push(UUID.fromString("01941d3c-0000-7000-8000-0000000000ff"), new Subscription(endpoint, browser.p256dh(), browser.auth()),
                "Aviso de Tropa", "Hay un aviso nuevo del Grupo Ñ.", Map.of("kind", "notice", "screen", "notice"));
    }

    @Test
    void the_browser_can_open_it_and_the_service_only_sees_noise() throws Exception {
        assertThat(channel().send(push("https://web.push.apple.com/Qabc"))).isEqualTo(Result.SENT);
        Received r = received.get(0);
        assertThat(r.path()).isEqualTo("/Qabc");
        assertThat(r.header("Content-Encoding")).isEqualTo("aes128gcm");
        assertThat(r.header("TTL")).isEqualTo("86400");
        assertThat(r.header("Topic")).matches("[A-Za-z0-9_-]{1,32}");
        assertThat(new String(r.body(), StandardCharsets.UTF_8)).doesNotContain("Tropa").doesNotContain("notice");
        JsonNode m = JSON.readTree(browser.open(r.body()));
        assertThat(m.propertyNames()).containsExactlyInAnyOrder("id", "title", "body", "data");
        assertThat(m.path("title").asString()).isEqualTo("Aviso de Tropa");
        assertThat(m.path("body").asString()).isEqualTo("Hay un aviso nuevo del Grupo Ñ.");
        assertThat(m.path("data").path("screen").asString()).isEqualTo("notice");
        assertThatThrownBy(() -> new FakeBrowser().open(r.body())).isInstanceOf(java.security.GeneralSecurityException.class);
    }

    @Test
    void a_retry_keeps_the_topic_and_never_the_same_cipher() {
        channel().send(push("https://web.push.apple.com/Qabc"));
        channel().send(push("https://web.push.apple.com/Qabc"));
        assertThat(received.get(0).header("Topic")).isEqualTo(received.get(1).header("Topic"));
        assertThat(received.get(0).body()).isNotEqualTo(received.get(1).body());
    }

    @Test
    void it_is_signed_for_that_service_and_for_less_than_a_day() throws Exception {
        channel().send(push("https://wns2-x.notify.windows.com/w/"));
        String h = received.get(0).header("Authorization");
        assertThat(h).startsWith("vapid t=").endsWith(", k=" + VAPID_PUBLIC);
        String[] jwt = h.substring("vapid t=".length(), h.indexOf(',')).split("\\.");
        Base64.Decoder d = Base64.getUrlDecoder();
        assertThat(JSON.readTree(d.decode(jwt[0])).path("alg").asString()).isEqualTo("ES256");
        JsonNode claims = JSON.readTree(d.decode(jwt[1]));
        assertThat(claims.path("aud").asString()).isEqualTo("https://wns2-x.notify.windows.com");
        assertThat(claims.path("sub").asString()).isEqualTo("mailto:push@example.com");
        assertThat(claims.path("exp").asLong()).isBetween(NOW.getEpochSecond() + 1, NOW.getEpochSecond() + 86400);
        Signature s = Signature.getInstance("SHA256withECDSAinP1363Format");
        s.initVerify(browser.key(d.decode(VAPID_PUBLIC)));
        s.update((jwt[0] + "." + jwt[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(s.verify(d.decode(jwt[2]))).isTrue();
    }

    @ParameterizedTest
    @ValueSource(ints = {404, 410})
    void one_that_no_longer_exists_is_told_apart(int gone) {
        status = gone;
        assertThat(channel().send(push("https://web.push.apple.com/Qabc"))).isEqualTo(Result.UNREGISTERED);
    }

    @ParameterizedTest
    @ValueSource(ints = {301, 302, 303, 307, 308, 400, 403, 413, 429, 500, 503})
    void anything_else_can_be_tried_again_no_redirect_is_followed_and_the_error_says_nothing(int other) {
        status = other;
        assertThatThrownBy(() -> channel().send(push("https://web.push.apple.com/Qabc"))).isInstanceOf(WebPushChannel.PushRefused.class)
                .hasMessageContaining(String.valueOf(other)).hasNoCause()
                .message().doesNotContain("Qabc").doesNotContain("secret-of-the-service");
        assertThat(received).hasSize(1);
    }

    @Test
    void a_service_that_does_not_answer_can_be_tried_again() {
        WebPushChannel c = channel();
        server.stop(0);
        assertThatThrownBy(() -> c.send(push("https://web.push.apple.com/Qabc"))).isInstanceOf(WebPushChannel.PushRefused.class);
    }

    @ParameterizedTest
    @ValueSource(strings = {"https://169.254.169.254/latest", "http://web.push.apple.com/x", "https://example.com/x"})
    void an_address_not_allowed_gets_no_request_even_if_it_was_stored(String endpoint) {
        assertThat(channel().send(push(endpoint))).isEqualTo(Result.UNREGISTERED);
        assertThat(received).isEmpty();
    }

    /** RFC 8291, appendix A. */
    @Test
    void the_example_of_the_standard_comes_out_byte_by_byte() {
        Subscription to = new Subscription("https://push.example.net/push/x",
                "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "BTBZMqHH6r4Tts7J_aSIgg");
        KeyPair own = new KeyPair(P256.publicKey(P256.decode(VAPID_PUBLIC)), P256.privateKey(P256.decode(VAPID_PRIVATE)));
        byte[] r = WebPushEncryption.encrypt(to, "When I grow up, I want to be a watermelon".getBytes(StandardCharsets.UTF_8), own,
                P256.decode("DGv6ra1nlYgDCS1FRnbzlw"));
        assertThat(P256.encode(r)).isEqualTo("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6"
                + "TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
    }

    @Test
    void only_a_point_of_the_curve_is_a_key() {
        assertThat(P256.isPublicKey(browser.p256dh())).isTrue();
        assertThat(P256.isAuth(browser.auth())).isTrue();
        byte[] off = Base64.getUrlDecoder().decode(browser.p256dh());
        off[64] ^= 1;
        for (String bad : new String[] {null, "", "x", browser.auth(), P256.encode(off), P256.encode(new byte[65]), browser.p256dh() + "=",
                browser.p256dh() + "A", "ñ".repeat(87)}) {
            assertThat(P256.isPublicKey(bad)).as("%s", bad).isFalse();
        }
        for (String bad : new String[] {null, "", browser.p256dh(), P256.encode(new byte[15]), browser.auth() + "=="}) {
            assertThat(P256.isAuth(bad)).as("%s", bad).isFalse();
        }
    }

    @Test
    void keys_that_are_not_a_pair_do_not_start_and_are_not_said() {
        for (String[] k : new String[][] {{browser.p256dh(), VAPID_PRIVATE}, {VAPID_PUBLIC, "short"}, {VAPID_PUBLIC, browser.auth()},
                {"nothing", VAPID_PRIVATE}}) {
            assertThatThrownBy(() -> new Vapid(k[0], k[1], "mailto:push@example.com", JSON)).isInstanceOf(IllegalStateException.class)
                    .hasNoCause().message().doesNotContain(k[1]);
        }
        assertThatThrownBy(() -> new Vapid(VAPID_PUBLIC, VAPID_PRIVATE, "push@example.com", JSON)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void neither_the_endpoint_nor_the_keys_are_written_by_accident() {
        assertThat(push("https://web.push.apple.com/Qabc").toString()).doesNotContain("Qabc").doesNotContain(browser.auth());
    }
}
