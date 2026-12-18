package app.mikraal.plataforma;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.plataforma.correo.CanalCorreo;
import app.mikraal.plataforma.correo.CanalCorreoSmtp;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;

/** Correo por SMTP al buzón de pruebas local (Mailpit real), que Bruno lee por su API. */
class CanalCorreoTest {

    static final GenericContainer<?> MAILPIT = new GenericContainer<>("axllent/mailpit:v1.35.1")
            .withExposedPorts(1025, 8025).waitingFor(Wait.forHttp("/readyz").forPort(8025));

    @BeforeAll
    static void arrancar() {
        MAILPIT.start();
    }

    @AfterAll
    static void parar() {
        MAILPIT.stop();
    }

    @Test
    void el_correo_llega_al_buzon_de_pruebas() throws Exception {
        CanalCorreo canal = new CanalCorreoSmtp(MAILPIT.getHost(), MAILPIT.getMappedPort(1025), "mikraal <no-responder@example.com>");
        canal.enviar(new CanalCorreo.Correo("prueba.familia@example.com", "Verifica tu correo en mikraal", "Código: 123456"));

        String api = "http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025) + "/api/v1/messages";
        String buzon = HttpClient.newHttpClient().send(HttpRequest.newBuilder(URI.create(api)).build(),
                HttpResponse.BodyHandlers.ofString()).body();
        assertThat(buzon).contains("prueba.familia@example.com").contains("Verifica tu correo en mikraal");
    }
}
