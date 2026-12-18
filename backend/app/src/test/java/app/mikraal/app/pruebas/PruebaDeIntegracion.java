package app.mikraal.app.pruebas;

import app.mikraal.app.MikraalApplication;
import app.mikraal.plataforma.pruebas.BaseDeDatosDePrueba;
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
 * Backend completo en perfil local con PostgreSQL y OpenFGA reales en contenedores, y la semilla cargada al
 * arrancar. El proveedor de identidad lo sustituye {@link Tokens}.
 */
@SpringBootTest(classes = MikraalApplication.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "mikraal.semilla.activa=true",
            "mikraal.eventos.repartidor-activo=false",
            "mikraal.archivos.crear-cubo=false",
            "mikraal.seguridad.emisor=" + Tokens.EMISOR,
            "mikraal.seguridad.audiencia=" + Tokens.AUDIENCIA,
            "mikraal.seguridad.jwks=http://localhost:1/sin-uso"
        })
@ActiveProfiles("local")
@Import(ConfiguracionDePrueba.class)
public abstract class PruebaDeIntegracion {

    public static final OpenFGAContainer OPENFGA = new OpenFGAContainer("openfga/openfga:v1.23.1");

    static {
        OPENFGA.start();
    }

    @DynamicPropertySource
    static void propiedades(DynamicPropertyRegistry r) {
        r.add("mikraal.bd.url", BaseDeDatosDePrueba::url);
        r.add("mikraal.permisos.openfga.url", OPENFGA::getHttpEndpoint);
    }

    @LocalServerPort
    protected int puerto;

    protected final HttpClient http = HttpClient.newHttpClient();

    protected HttpResponse<String> get(String ruta, String token) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + puerto + ruta)).GET();
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    protected HttpResponse<String> enviar(String metodo, String ruta, String token, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + puerto + ruta))
                .method(metodo, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json))
                .header("Content-Type", "application/json");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    protected static String sid() {
        return UUID.randomUUID().toString();
    }
}
