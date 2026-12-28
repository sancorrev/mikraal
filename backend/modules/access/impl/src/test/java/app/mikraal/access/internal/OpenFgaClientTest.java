package app.mikraal.access.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/**
 * Two writes of the same tuple at once (the request's thread and the periodic dispatcher): OpenFGA aborts one of them
 * with a 409, which is not an outage. A stub, because the real conflict cannot be provoked at will.
 */
class OpenFgaClientTest {

    static final List<OpenFgaClient.Key> TUPLE = List.of(new OpenFgaClient.Key("group:a", "group", "member:b"));

    HttpServer server;
    OpenFgaClient client;
    final AtomicInteger calls = new AtomicInteger();
    volatile int failures;
    volatile int status;
    /** How the batches are answered, or null for the rest. */
    volatile java.util.function.IntFunction<String> batch;

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", exchange -> {
            String sent = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            boolean fails = calls.incrementAndGet() <= failures;
            byte[] body = (fails ? "{\"code\":\"Aborted\"}" : batch == null ? "{\"allowed\":true}"
                    : batch.apply(sent.split("correlation_id", -1).length - 1)).getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(fails ? status : 200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        client = new OpenFgaClient("http://localhost:" + server.getAddress().getPort(), "test", JsonMapper.builder().build());
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    @Test
    void a_write_aborted_by_a_conflict_is_repeated() {
        failures = 2;
        status = 409;
        client.write(TUPLE, List.of());
        assertThat(calls).hasValue(3);
    }

    @Test
    void a_conflict_that_does_not_end_fails_closed_after_a_few_attempts() {
        failures = Integer.MAX_VALUE;
        status = 409;
        assertThatThrownBy(() -> client.write(List.of(), TUPLE)).isInstanceOf(PermissionsUnavailable.class);
        assertThat(calls).hasValue(OpenFgaClient.WRITE_ATTEMPTS);
    }

    @Test
    void any_other_error_is_not_repeated_here() {
        failures = 1;
        status = 500;
        assertThatThrownBy(() -> client.write(TUPLE, List.of())).isInstanceOf(PermissionsUnavailable.class);
        assertThat(calls).hasValue(1);
    }

    static List<OpenFgaClient.Key> keys(int n) {
        return java.util.stream.IntStream.range(0, n).mapToObj(i -> new OpenFgaClient.Key("account:a", "view", "member:" + i)).toList();
    }

    @Test
    void many_checks_go_in_batches_and_come_back_in_order() {
        batch = n -> "{\"result\":{" + java.util.stream.IntStream.range(0, n).mapToObj(i -> "\"c" + (n - 1 - i) + "\":{\"allowed\":"
                + ((n - 1 - i) % 3 == 0) + "}").collect(java.util.stream.Collectors.joining(",")) + "}}";
        List<Boolean> r = client.check(keys(OpenFgaClient.BATCH + 7));
        assertThat(calls).hasValue(2);
        assertThat(r).hasSize(OpenFgaClient.BATCH + 7);
        assertThat(r.subList(0, 4)).containsExactly(true, false, false, true);
        assertThat(r.subList(OpenFgaClient.BATCH, OpenFgaClient.BATCH + 4)).containsExactly(true, false, false, true);
    }

    @Test
    void a_check_without_an_answer_or_with_an_error_fails_closed() {
        for (String answer : List.of("{\"result\":{\"c0\":{\"allowed\":true}}}", "{}",
                "{\"result\":{\"c0\":{\"allowed\":true},\"c1\":{\"error\":{\"message\":\"x\"}}}}")) {
            batch = n -> answer;
            assertThatThrownBy(() -> client.check(keys(2))).as(answer).isInstanceOf(PermissionsUnavailable.class);
        }
    }
}
