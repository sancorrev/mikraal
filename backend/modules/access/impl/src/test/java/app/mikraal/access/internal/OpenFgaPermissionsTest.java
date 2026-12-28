package app.mikraal.access.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.RequestMemo;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/** How many times OpenFGA is asked while a request that joins many areas is answered, and anywhere else. A stub that counts. */
class OpenFgaPermissionsTest {

    static final UUID ANA = new UUID(1, 1);
    static final UUID MARTA = new UUID(1, 2);
    static final UUID BREZO = new UUID(2, 1);
    static final UUID DRAGO = new UUID(2, 2);
    static final UUID MEMBER = new UUID(3, 1);

    final AtomicInteger calls = new AtomicInteger();
    volatile boolean down;
    HttpServer server;
    Permissions permissions;

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", exchange -> {
            exchange.getRequestBody().readAllBytes();
            calls.incrementAndGet();
            byte[] body = ("{\"allowed\":true,\"objects\":[\"member:" + MEMBER + "\"]}").getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(down ? 500 : 200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        permissions = new OpenFgaPermissions(new OpenFgaClient("http://localhost:" + server.getAddress().getPort(), "test",
                JsonMapper.builder().build()));
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    List<UUID> list(UUID account, UUID group, String relation, String type) {
        return CurrentContext.with(Context.ofAccount(account, group), () -> permissions.objectsWith(account, relation, type));
    }

    @Test
    void the_same_list_is_asked_once_per_request_and_again_in_the_next_one() {
        for (int request = 1; request <= 2; request++) {
            RequestMemo.during(() -> {
                assertThat(list(MARTA, BREZO, "view_health", "member")).containsExactly(MEMBER);
                return assertThat(list(MARTA, BREZO, "view_health", "member")).containsExactly(MEMBER);
            });
            assertThat(calls).hasValue(request);
        }
    }

    @Test
    void another_relation_type_account_or_group_is_another_question() {
        RequestMemo.during(() -> {
            list(MARTA, BREZO, "view_health", "member");
            list(MARTA, BREZO, "review_as_secretary", "member");
            list(MARTA, BREZO, "view_health", "section");
            list(ANA, BREZO, "view_health", "member");
            return list(MARTA, DRAGO, "view_health", "member");
        });
        assertThat(calls).hasValue(5);
    }

    @Test
    void outside_a_request_that_remembers_every_question_reaches_openfga() {
        list(MARTA, BREZO, "view_health", "member");
        list(MARTA, BREZO, "view_health", "member");
        CurrentContext.with(Context.ofAccount(MARTA, BREZO), () -> {
            assertThat(permissions.can(MARTA, "coordinator", FgaObject.group(BREZO))).isTrue();
            assertThat(permissions.can(MARTA, "coordinator", FgaObject.group(BREZO))).isTrue();
        });
        assertThat(calls).hasValue(4);
    }

    @Test
    void a_failure_is_not_remembered_as_an_empty_list() {
        RequestMemo.during(() -> {
            down = true;
            assertThatThrownBy(() -> list(MARTA, BREZO, "view_health", "member")).isInstanceOf(PermissionsUnavailable.class);
            down = false;
            return assertThat(list(MARTA, BREZO, "view_health", "member")).containsExactly(MEMBER);
        });
        assertThat(calls).hasValue(2);
    }
}
