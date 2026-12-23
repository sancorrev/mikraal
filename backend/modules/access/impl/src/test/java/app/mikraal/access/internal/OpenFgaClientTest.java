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

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", exchange -> {
            exchange.getRequestBody().readAllBytes();
            boolean fails = calls.incrementAndGet() <= failures;
            byte[] body = (fails ? "{\"code\":\"Aborted\"}" : "{\"allowed\":true}").getBytes(StandardCharsets.UTF_8);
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
}
