package app.mikraal.platform;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.email.SmtpEmailChannel;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;

/** Email over SMTP to the local test mailbox (real Mailpit), which Bruno reads through its API. */
class EmailChannelTest {

    static final GenericContainer<?> MAILPIT = new GenericContainer<>("axllent/mailpit:v1.35.1")
            .withExposedPorts(1025, 8025).waitingFor(Wait.forHttp("/readyz").forPort(8025));

    @BeforeAll
    static void start() {
        MAILPIT.start();
    }

    @AfterAll
    static void stop() {
        MAILPIT.stop();
    }

    @Test
    void the_email_reaches_the_test_mailbox() throws Exception {
        EmailChannel channel = new SmtpEmailChannel(MAILPIT.getHost(), MAILPIT.getMappedPort(1025), "mikraal <no-responder@example.com>");
        channel.send(new EmailChannel.Email("test.family@example.com", "Verifica tu correo en mikraal", "Código: 123456"));

        String api = "http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025) + "/api/v1/messages";
        String inbox = HttpClient.newHttpClient().send(HttpRequest.newBuilder(URI.create(api)).build(),
                HttpResponse.BodyHandlers.ofString()).body();
        assertThat(inbox).contains("test.family@example.com").contains("Verifica tu correo en mikraal");
    }
}
