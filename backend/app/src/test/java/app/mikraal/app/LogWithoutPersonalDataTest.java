package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.Tokens;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.context.TestPropertySource;

/**
 * No personal data in the log: everything the backend writes at startup (migrations and
 * seed included) and while serving requests, failing ones too, is captured and every seed value is searched for.
 */
@ExtendWith(OutputCaptureExtension.class)
@TestPropertySource(properties = "mikraal.test.own-context=log")
class LogWithoutPersonalDataTest extends IntegrationTest {

    @Test
    void the_log_contains_no_personal_data(CapturedOutput output) throws Exception {
        String token = Tokens.of(SeedData.subject("ana"), sid());
        get("/v1/test/context", token);
        get("/v1/test/failure", token);
        get("/v1/family/does-not-exist", token);
        get("/v1/test/context", "fake-token");

        String log = output.getAll();
        assertThat(log).contains("Seed loaded").contains("Internal error id=");
        for (String data : SeedData.personalData()) {
            assertThat(log).as("The log contains «%s»", data).doesNotContain(data);
        }
        assertThat(log).doesNotContain("Bearer ").doesNotContain(token);
    }
}
