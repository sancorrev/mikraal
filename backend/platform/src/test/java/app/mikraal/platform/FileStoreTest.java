package app.mikraal.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.files.S3Store;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.NoActiveGroup;
import app.mikraal.platform.id.Ids;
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

/** S3-compatible storage (real RustFS in a container). */
class FileStoreTest {

    static final GenericContainer<?> S3 = new GenericContainer<>("rustfs/rustfs:1.0.7")
            .withEnv("RUSTFS_ACCESS_KEY", "test")
            .withEnv("RUSTFS_SECRET_KEY", "test-secret")
            .withExposedPorts(9000)
            .waitingFor(Wait.forListeningPort());
    static S3Store store;
    static final UUID BREZO = Ids.newId();
    static final UUID DRAGO = Ids.newId();
    static final HttpClient HTTP = HttpClient.newHttpClient();

    @BeforeAll
    static void start() {
        S3.start();
        String url = "http://" + S3.getHost() + ":" + S3.getMappedPort(9000);
        store = new S3Store(new S3Store.Config(url, url, "us-east-1", "mikraal-test", "test", "test-secret", true));
    }

    @AfterAll
    static void stop() {
        store.close();
        S3.stop();
    }

    static <T> T in(UUID group, Supplier<T> f) {
        return CurrentContext.with(Context.system(group), f);
    }

    @Test
    void stores_and_reads_under_the_group_prefix_and_another_group_cannot_reach_it() {
        byte[] pdf = "%PDF-1.4 inventado".getBytes(StandardCharsets.UTF_8);
        in(BREZO, () -> {
            store.save("documentos/tarjeta.pdf", pdf, "application/pdf");
            return null;
        });
        assertThat(in(BREZO, () -> store.read("documentos/tarjeta.pdf"))).isEqualTo(pdf);
        assertThat(in(BREZO, () -> store.exists("documentos/tarjeta.pdf"))).isTrue();
        // The same key from Drago points to its own prefix: it does not exist.
        assertThat(in(DRAGO, () -> store.exists("documentos/tarjeta.pdf"))).isFalse();
        // Not even with path tricks.
        assertThatThrownBy(() -> in(DRAGO, () -> store.read("../" + BREZO + "/documentos/tarjeta.pdf")))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> in(DRAGO, () -> store.read("/groups/" + BREZO + "/documentos/tarjeta.pdf")))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void without_group_it_cannot_be_used() {
        assertThatThrownBy(() -> store.save("x", new byte[] {1}, "application/pdf")).isInstanceOf(NoActiveGroup.class);
    }

    @Test
    void signed_urls_work_expire_and_last_no_more_than_fifteen_minutes() throws Exception {
        in(BREZO, () -> {
            store.save("fotos/carnet.jpg", new byte[] {1, 2, 3}, "image/jpeg");
            return null;
        });
        URI url = in(BREZO, () -> store.downloadUrl("fotos/carnet.jpg", Duration.ofMinutes(5)));
        assertThat(url.getPath()).contains("/groups/" + BREZO + "/fotos/carnet.jpg");
        assertThat(HTTP.send(HttpRequest.newBuilder(url).build(), HttpResponse.BodyHandlers.ofByteArray()).body())
                .containsExactly(1, 2, 3);

        URI lengthy = in(BREZO, () -> store.downloadUrl("fotos/carnet.jpg", Duration.ofDays(7)));
        assertThat(lengthy.getQuery()).contains("X-Amz-Expires=" + FileStore.MAX_VALIDITY.toSeconds());

        URI brief = in(BREZO, () -> store.downloadUrl("fotos/carnet.jpg", Duration.ofSeconds(1)));
        Thread.sleep(2500);
        assertThat(HTTP.send(HttpRequest.newBuilder(brief).build(), HttpResponse.BodyHandlers.discarding()).statusCode())
                .isEqualTo(403);
    }

    @Test
    void uploads_work_with_a_signed_url() throws Exception {
        URI upload = in(BREZO, () -> store.uploadUrl("subidas/justificante.pdf", "application/pdf", Duration.ofMinutes(2)));
        HttpResponse<Void> r = HTTP.send(HttpRequest.newBuilder(upload).header("Content-Type", "application/pdf")
                .PUT(HttpRequest.BodyPublishers.ofByteArray(new byte[] {9, 9})).build(), HttpResponse.BodyHandlers.discarding());
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(in(BREZO, () -> store.read("subidas/justificante.pdf"))).containsExactly(9, 9);
    }
}
