package app.mikraal.acceso.interno;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.BindMode;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.output.OutputFrame;
import org.testcontainers.containers.startupcheck.OneShotStartupCheckStrategy;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * El modelo de permisos se escribe en modelo.fga y se prueba con modelo.fga.yaml (quién puede y quién no, caso a
 * caso). modelo.json, que es lo que sube el backend, tiene que ser su traducción exacta.
 */
class ModeloDePermisosTest {

    static final String CLI = "openfga/cli:v0.9.0";
    static final Path PERMISOS = Path.of("src/main/resources/permisos").toAbsolutePath();

    static String fga(String... orden) {
        try (GenericContainer<?> cli = new GenericContainer<>(CLI)
                .withFileSystemBind(PERMISOS.toString(), "/m", BindMode.READ_ONLY)
                .withCommand(orden)
                .withStartupCheckStrategy(new OneShotStartupCheckStrategy().withTimeout(Duration.ofMinutes(2)))) {
            cli.start();
            return cli.getLogs(OutputFrame.OutputType.STDOUT);
        }
    }

    @Test
    void las_pruebas_del_modelo_pasan() {
        // Si alguna comprobación falla, la CLI sale con error y el contenedor no «arranca».
        String salida = fga("model", "test", "--tests", "/m/modelo.fga.yaml");
        assertThat(salida).doesNotContain("FAIL");
    }

    @Test
    void modelo_json_es_la_traduccion_de_modelo_fga() throws Exception {
        JsonMapper json = JsonMapper.builder().build();
        JsonNode traducido = json.readTree(fga("model", "transform", "--file", "/m/modelo.fga"));
        JsonNode guardado = json.readTree(Files.readString(PERMISOS.resolve("modelo.json")));
        assertThat(guardado).as("regenera modelo.json con: docker run --rm -v \"$PWD\":/m " + CLI
                + " model transform --file /m/modelo.fga > modelo.json").isEqualTo(traducido);
    }
}
