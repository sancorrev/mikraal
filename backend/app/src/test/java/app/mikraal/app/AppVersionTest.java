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
 * also shows the update screen. Local minimums: android 1.0.0, ios 1.0.0.
 */
class AppVersionTest extends IntegrationTest {

    static final String HEADER = "Mikraal-App";

    @Test
    void a_version_below_the_minimum_gets_426_with_the_minimum_even_without_session() throws Exception {
        JsonNode n = problem(get("/v1/family/home", null, HEADER, "android/0.9.9"), 426, "app-version-unsupported");
        assertThat(n.path("platform").asString()).isEqualTo("android");
        assertThat(n.path("minVersion").asString()).isEqualTo("1.0.0");

        JsonNode ios = problem(get("/v1/family/home", null, HEADER, "ios/0.10.0"), 426, "app-version-unsupported");
        assertThat(ios.path("platform").asString()).isEqualTo("ios");
    }

    @Test
    void a_version_below_the_minimum_is_not_supported() throws Exception {
        problem(get("/v1/family/home", null, HEADER, "android/1.0.0-beta.2"), 426, "app-version-unsupported");
    }

    @Test
    void without_or_malformed_header_gets_app_version_required() throws Exception {
        problem(get("/v1/family/home", null), 400, "app-version-required");
        for (String bad : new String[] {"web/1.0.0", "android", "android/1.0", "android/one.two.three", " "}) {
            problem(get("/v1/family/home", null, HEADER, bad), 400, "app-version-required");
        }
    }

    @Test
    void with_a_supported_version_the_request_goes_on_to_the_session() throws Exception {
        problem(get("/v1/family/home", null, HEADER, "android/1.0.0"), 401, "unauthenticated");
        problem(get("/v1/family/home", null, HEADER, "ios/12.3.0+build.7"), 401, "unauthenticated");
        String token = Tokens.of(SeedData.subject("ana"), sid());
        problem(get("/v1/family/does-not-exist", token, HEADER, "android/1.10.0"), 404, "not-found");
    }

    @Test
    void the_kraal_web_and_common_routes_carry_no_version_header() throws Exception {
        assertThat(get("/health", null).statusCode()).isEqualTo(200);
        problem(get("/v1/kraal/home", null), 401, "unauthenticated");
    }
}
