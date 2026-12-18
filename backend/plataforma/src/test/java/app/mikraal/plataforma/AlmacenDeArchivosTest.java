package app.mikraal.plataforma;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.plataforma.archivos.AlmacenDeArchivos;
import app.mikraal.plataforma.archivos.AlmacenS3;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.contexto.SinGrupoActivo;
import app.mikraal.plataforma.id.Ids;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;

/** Almacenamiento compatible con S3 (RustFS real en un contenedor). */
class AlmacenDeArchivosTest {

    static final GenericContainer<?> S3 = new GenericContainer<>("rustfs/rustfs:1.0.7")
            .withEnv("RUSTFS_ACCESS_KEY", "prueba")
            .withEnv("RUSTFS_SECRET_KEY", "prueba-secreto")
            .withExposedPorts(9000)
            .waitingFor(Wait.forListeningPort());
    static AlmacenS3 almacen;
    static final UUID BREZO = Ids.nuevo();
    static final UUID DRAGO = Ids.nuevo();
    static final HttpClient HTTP = HttpClient.newHttpClient();

    @BeforeAll
    static void arrancar() {
        S3.start();
        String url = "http://" + S3.getHost() + ":" + S3.getMappedPort(9000);
        almacen = new AlmacenS3(new AlmacenS3.Config(url, url, "us-east-1", "mikraal-prueba", "prueba", "prueba-secreto", true));
    }

    @AfterAll
    static void parar() {
        almacen.close();
        S3.stop();
    }

    static <T> T en(UUID grupo, Supplier<T> f) {
        return ContextoActual.con(Contexto.sistema(grupo), f);
    }

    @Test
    void guarda_y_lee_bajo_el_prefijo_del_grupo_y_otro_grupo_no_lo_alcanza() {
        byte[] pdf = "%PDF-1.4 inventado".getBytes(StandardCharsets.UTF_8);
        en(BREZO, () -> {
            almacen.guardar("documentos/tarjeta.pdf", pdf, "application/pdf");
            return null;
        });
        assertThat(en(BREZO, () -> almacen.leer("documentos/tarjeta.pdf"))).isEqualTo(pdf);
        assertThat(en(BREZO, () -> almacen.existe("documentos/tarjeta.pdf"))).isTrue();
        // La misma clave desde Drago apunta a su propio prefijo: no existe.
        assertThat(en(DRAGO, () -> almacen.existe("documentos/tarjeta.pdf"))).isFalse();
        // Ni con trucos de ruta.
        assertThatThrownBy(() -> en(DRAGO, () -> almacen.leer("../" + BREZO + "/documentos/tarjeta.pdf")))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> en(DRAGO, () -> almacen.leer("/grupos/" + BREZO + "/documentos/tarjeta.pdf")))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void sin_grupo_no_se_puede_usar() {
        assertThatThrownBy(() -> almacen.guardar("x", new byte[] {1}, "application/pdf")).isInstanceOf(SinGrupoActivo.class);
    }

    @Test
    void las_url_firmadas_funcionan_caducan_y_no_duran_mas_de_quince_minutos() throws Exception {
        en(BREZO, () -> {
            almacen.guardar("fotos/carnet.jpg", new byte[] {1, 2, 3}, "image/jpeg");
            return null;
        });
        URI url = en(BREZO, () -> almacen.urlDeDescarga("fotos/carnet.jpg", Duration.ofMinutes(5)));
        assertThat(url.getPath()).contains("/grupos/" + BREZO + "/fotos/carnet.jpg");
        assertThat(HTTP.send(HttpRequest.newBuilder(url).build(), HttpResponse.BodyHandlers.ofByteArray()).body())
                .containsExactly(1, 2, 3);

        URI larga = en(BREZO, () -> almacen.urlDeDescarga("fotos/carnet.jpg", Duration.ofDays(7)));
        assertThat(larga.getQuery()).contains("X-Amz-Expires=" + AlmacenDeArchivos.VALIDEZ_MAXIMA.toSeconds());

        URI corta = en(BREZO, () -> almacen.urlDeDescarga("fotos/carnet.jpg", Duration.ofSeconds(1)));
        Thread.sleep(2500);
        assertThat(HTTP.send(HttpRequest.newBuilder(corta).build(), HttpResponse.BodyHandlers.discarding()).statusCode())
                .isEqualTo(403);
    }

    @Test
    void se_puede_subir_con_una_url_firmada() throws Exception {
        URI subida = en(BREZO, () -> almacen.urlDeSubida("subidas/justificante.pdf", "application/pdf", Duration.ofMinutes(2)));
        HttpResponse<Void> r = HTTP.send(HttpRequest.newBuilder(subida).header("Content-Type", "application/pdf")
                .PUT(HttpRequest.BodyPublishers.ofByteArray(new byte[] {9, 9})).build(), HttpResponse.BodyHandlers.discarding());
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(en(BREZO, () -> almacen.leer("subidas/justificante.pdf"))).containsExactly(9, 9);
    }
}
