package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.Tokens;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/** The request language comes from Accept-Language and is always one of the four supported. */
class RequestLanguageTest extends IntegrationTest {

    String language(String acceptLanguage) throws Exception {
        String token = Tokens.of(SeedData.subject("ana"), sid());
        var r = acceptLanguage == null ? get("/v1/test/context", token)
                : get("/v1/test/context", token, "Accept-Language", acceptLanguage);
        assertThat(r.statusCode()).isEqualTo(200);
        return JsonMapper.builder().build().readTree(r.body()).path("language").asString();
    }

    @Test
    void every_supported_language_is_respected() throws Exception {
        assertThat(language("es-ES")).isEqualTo("es-ES");
        assertThat(language("ca-ES")).isEqualTo("ca-ES");
        assertThat(language("ca-ES-valencia")).isEqualTo("ca-ES-valencia");
        assertThat(language("eu-ES")).isEqualTo("eu-ES");
    }

    @Test
    void without_or_with_unsupported_language_it_is_spanish() throws Exception {
        assertThat(language(null)).isEqualTo("es-ES");
        assertThat(language("gl-ES")).isEqualTo("es-ES");
        assertThat(language("en-GB,fr;q=0.8")).isEqualTo("es-ES");
        assertThat(language("not a tag;;q=x")).isEqualTo("es-ES");
    }

    @Test
    void the_first_supported_one_by_preference_is_chosen() throws Exception {
        assertThat(language("fr-FR, eu;q=0.9, es;q=0.8")).isEqualTo("eu-ES");
        assertThat(language("es;q=0.5, ca-ES-valencia;q=0.9")).isEqualTo("ca-ES-valencia");
        assertThat(language("ca")).isEqualTo("ca-ES");
    }
}
