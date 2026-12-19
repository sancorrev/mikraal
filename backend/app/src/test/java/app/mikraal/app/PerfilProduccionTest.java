package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.pruebas.ConfiguracionDePrueba;
import app.mikraal.app.pruebas.PruebaDeIntegracion;
import app.mikraal.app.pruebas.Tokens;
import app.mikraal.plataforma.pruebas.BaseDeDatosDePrueba;
import app.mikraal.plataforma.reloj.RelojAjustable;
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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Fuera del perfil local no existen el reloj ajustable, sus rutas, la semilla ni el cliente «bruno».
 * Se arranca con el perfil «test», que solo añade la clave maestra de desarrollo.
 */
@SpringBootTest(classes = MikraalApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "mikraal.eventos.repartidor-activo=false",
            "mikraal.cifrado.clave-maestra-local=bWlrcmFhbC1zb2xvLWRlc2Fycm9sbG8tbm8tdmFsZS0=",
            "mikraal.archivos.endpoint=http://localhost:1", "mikraal.archivos.cubo=x",
            "mikraal.archivos.acceso=x", "mikraal.archivos.secreto=x",
            "mikraal.correo.smtp.host=localhost", "mikraal.correo.remitente=x@example.com",
            "mikraal.seguridad.emisor=" + Tokens.EMISOR, "mikraal.seguridad.audiencia=" + Tokens.AUDIENCIA,
            "mikraal.seguridad.jwks=http://localhost:1/sin-uso",
            // Producción solo arranca con condiciones publicadas, no con el BORRADOR (D6).
            "mikraal.condiciones.version=2027-01"
        })
@ActiveProfiles("test")
@Import(ConfiguracionDePrueba.class)
class PerfilProduccionTest {

    @DynamicPropertySource
    static void propiedades(DynamicPropertyRegistry r) {
        r.add("mikraal.bd.url", BaseDeDatosDePrueba::url);
        r.add("mikraal.permisos.openfga.url", PruebaDeIntegracion.OPENFGA::getHttpEndpoint);
        for (String m : new String[] {"plataforma", "acceso", "grupo", "tesoreria", "actividades"}) {
            r.add("mikraal.bd." + m + ".usuario", () -> m + "_app");
            r.add("mikraal.bd." + m + ".clave", () -> m + "_app");
            r.add("mikraal.bd." + m + ".dueno-usuario", () -> m + "_dueno");
            r.add("mikraal.bd." + m + ".dueno-clave", () -> m + "_dueno");
        }
    }

    @LocalServerPort
    int puerto;
    @Autowired
    Clock reloj;
    @Autowired
    org.springframework.context.ApplicationContext contexto;

    @Test
    void el_reloj_no_se_puede_mover_y_su_ruta_no_existe() throws Exception {
        assertThat(reloj).isNotInstanceOf(RelojAjustable.class);
        HttpClient http = HttpClient.newHttpClient();
        HttpResponse<String> sinToken = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + puerto + "/v1/dev/reloj"))
                .PUT(HttpRequest.BodyPublishers.ofString("{\"ahora\":\"2040-01-01T00:00:00Z\"}"))
                .header("Content-Type", "application/json").build(), HttpResponse.BodyHandlers.ofString());
        assertThat(sinToken.statusCode()).isIn(401, 403);
        HttpResponse<String> conToken = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + puerto + "/v1/dev/reloj"))
                .header("Authorization", "Bearer " + Tokens.de(UUID.randomUUID().toString(), "s")).GET().build(),
                HttpResponse.BodyHandlers.ofString());
        assertThat(conToken.statusCode()).isIn(403, 404);
    }

    @Test
    void no_hay_semilla_ni_sembradores() {
        assertThat(contexto.getBeansOfType(app.mikraal.plataforma.semilla.Sembrador.class)).isEmpty();
    }

    @Test
    void el_cliente_bruno_solo_existe_en_la_configuracion_local() throws Exception {
        Path raiz = Path.of(System.getProperty("mikraal.raiz"));
        try (Stream<Path> ficheros = Files.walk(raiz.resolve("backend/app/src/main/resources"))) {
            ficheros.filter(Files::isRegularFile).forEach(f -> {
                try {
                    assertThat(Files.readString(f)).as(f.toString()).doesNotContainIgnoringCase("bruno");
                } catch (java.io.IOException e) {
                    throw new java.io.UncheckedIOException(e);
                }
            });
        }
        // El realm con el cliente «bruno» está solo en infra/local, que no se despliega.
        assertThat(raiz.resolve("infra/local/keycloak/mikraal-realm.json")).exists();
    }
}
