package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.Tokens;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/**
 * Some installed apps never update: every /v1/family/** request requires the Mikraal-App header and rejects
 * versions below the minimum with 426, even before looking at the session, so that an app without a session
 * also shows the update screen. The header is the app's version only: no operating system, no technology. Local
 * minimum: 0.1.0, the first version of the families PWA.
 */
class AppVersionTest extends IntegrationTest {

    static final String HEADER = "Mikraal-App";

    @Test
    void a_version_below_the_minimum_gets_426_with_the_minimum_even_without_session() throws Exception {
        JsonNode n = problem(get("/v1/family/home", null, HEADER, "0.0.9"), 426, "app-version-unsupported");
        assertThat(n.path("minVersion").asString()).isEqualTo("0.1.0");
        // It says nothing about where the app runs.
        assertThat(n.has("platform")).isFalse();
    }

    @Test
    void a_pre_release_of_the_minimum_is_not_supported() throws Exception {
        problem(get("/v1/family/home", null, HEADER, "0.1.0-beta.2"), 426, "app-version-unsupported");
    }

    @Test
    void without_or_malformed_header_gets_app_version_required() throws Exception {
        problem(get("/v1/family/home", null), 400, "app-version-required");
        // An operating system or a technology in front is not a version.
        for (String bad : new String[] {"android/1.0.0", "ios/1.0.0", "web/1.0.0", "v1.0.0", "1.0", "one.two.three", " "}) {
            problem(get("/v1/family/home", null, HEADER, bad), 400, "app-version-required");
        }
    }

    @Test
    void with_a_supported_version_the_request_goes_on_to_the_session() throws Exception {
        problem(get("/v1/family/home", null, HEADER, "0.1.0"), 401, "unauthenticated");
        problem(get("/v1/family/home", null, HEADER, "12.3.0+build.7"), 401, "unauthenticated");
        String token = Tokens.of(SeedData.subject("ana"), sid());
        // 0.10.0 is later than 0.9.0, although «0.10» < «0.9» as text.
        problem(get("/v1/family/does-not-exist", token, HEADER, "0.10.0"), 404, "not-found");
    }

    @Test
    void the_kraal_web_and_common_routes_carry_no_version_header() throws Exception {
        assertThat(get("/health", null).statusCode()).isEqualTo(200);
        problem(get("/v1/kraal/home", null), 401, "unauthenticated");
    }
}
