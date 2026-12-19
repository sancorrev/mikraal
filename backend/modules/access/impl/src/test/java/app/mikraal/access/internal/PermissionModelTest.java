package app.mikraal.access.internal;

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
 * The permission model is written in model.fga and tested with model.fga.yaml (who can and who cannot, case by
 * case). model.json, which the backend uploads, must be its exact translation.
 */
class PermissionModelTest {

    static final String CLI = "openfga/cli:v0.9.0";
    static final Path PERMISSIONS = Path.of("src/main/resources/permissions").toAbsolutePath();

    static String fga(String... order) {
        try (GenericContainer<?> cli = new GenericContainer<>(CLI)
                .withFileSystemBind(PERMISSIONS.toString(), "/m", BindMode.READ_ONLY)
                .withCommand(order)
                .withStartupCheckStrategy(new OneShotStartupCheckStrategy().withTimeout(Duration.ofMinutes(2)))) {
            cli.start();
            return cli.getLogs(OutputFrame.OutputType.STDOUT);
        }
    }

    @Test
    void the_model_tests_pass() {
        // If any check fails, the CLI exits with an error and the container does not "start".
        String output = fga("model", "test", "--tests", "/m/model.fga.yaml");
        assertThat(output).doesNotContain("FAIL");
    }

    @Test
    void model_json_is_the_translation_of_model_fga() throws Exception {
        JsonMapper json = JsonMapper.builder().build();
        JsonNode translated = json.readTree(fga("model", "transform", "--file", "/m/model.fga"));
        JsonNode saved = json.readTree(Files.readString(PERMISSIONS.resolve("model.json")));
        assertThat(saved).as("regenerate model.json with: docker run --rm -v \"$PWD\":/m " + CLI
                + " model transform --file /m/model.fga > model.json").isEqualTo(translated);
    }
}
