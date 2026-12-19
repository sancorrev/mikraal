package app.mikraal.platform.language;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Locale;
import org.junit.jupiter.api.Test;
import org.springframework.context.i18n.LocaleContextHolder;

class LanguageTest {

    final TextCatalog texts = new TextCatalog();

    @Test
    void in_valencian_an_untranslated_text_falls_back_to_catalan_then_spanish() {
        assertThat(texts.text("test", "greeting", Language.CA_ES_VALENCIA, "Ana")).isEqualTo("Hola, Ana (valencià)");
        assertThat(texts.text("test", "farewell", Language.CA_ES_VALENCIA)).isEqualTo("Fins aviat");
        assertThat(texts.text("test", "spanish_only", Language.CA_ES_VALENCIA)).isEqualTo("Solo en castellano");
    }

    @Test
    void any_other_language_falls_back_to_spanish() {
        assertThat(texts.text("test", "greeting", Language.EU_ES, "Ana")).isEqualTo("Kaixo, Ana");
        assertThat(texts.text("test", "farewell", Language.EU_ES)).isEqualTo("Hasta pronto");
        assertThat(texts.text("test", "farewell", Language.CA_ES)).isEqualTo("Fins aviat");
        assertThat(texts.text("test", "spanish_only", Language.CA_ES)).isEqualTo("Solo en castellano");
    }

    @Test
    void a_key_missing_in_spanish_is_an_error_and_is_not_invented() {
        assertThatThrownBy(() -> texts.text("test", "missing", Language.ES_ES)).isInstanceOf(MissingText.class);
        // Even if it is in another language: Spanish is the reference.
        assertThatThrownBy(() -> texts.text("test", "extra", Language.EU_ES)).isInstanceOf(MissingText.class);
        assertThat(texts.keysWithoutSpanish("test")).containsExactly("eu-ES:extra");
    }

    @Test
    void the_product_catalogs_have_everything_in_spanish() {
        // The catalogs in src/main/resources/texts that exist: no key outside Spanish.
        for (String catalog : texts.catalogs()) {
            if (!catalog.equals("test")) {
                assertThat(texts.keysWithoutSpanish(catalog)).as(catalog).isEmpty();
            }
        }
        assertThat(texts.catalogs()).contains("test");
    }

    @Test
    void resolves_accept_language_with_the_fallback_rule() {
        assertThat(Language.fromAcceptLanguage("ca-ES-valencia")).isEqualTo(Language.CA_ES_VALENCIA);
        assertThat(Language.fromAcceptLanguage("ca-valencia")).isEqualTo(Language.CA_ES_VALENCIA);
        assertThat(Language.fromAcceptLanguage("CA-es")).isEqualTo(Language.CA_ES);
        assertThat(Language.fromAcceptLanguage("eu")).isEqualTo(Language.EU_ES);
        assertThat(Language.fromAcceptLanguage("es-MX")).isEqualTo(Language.ES_ES);
        assertThat(Language.fromAcceptLanguage("pt-PT, gl;q=0.9")).isEqualTo(Language.ES_ES);
        assertThat(Language.fromAcceptLanguage("en;q=1, ca;q=0.2, eu;q=0.4")).isEqualTo(Language.EU_ES);
        assertThat(Language.fromAcceptLanguage("eu;q=0, ca")).isEqualTo(Language.CA_ES);
        assertThat(Language.fromAcceptLanguage(null)).isEqualTo(Language.ES_ES);
        assertThat(Language.fromAcceptLanguage(";;q=x,,")).isEqualTo(Language.ES_ES);
    }

    @Test
    void the_tag_round_trips_and_the_current_language() {
        for (Language i : Language.values()) {
            assertThat(Language.fromLabel(i.label())).contains(i);
            assertThat(Language.of(i.locale())).isEqualTo(i);
        }
        assertThat(Language.fromLabel("fr-FR")).isEmpty();
        assertThat(List.of(Language.values())).extracting(Language::label)
                .containsExactly("es-ES", "ca-ES", "ca-ES-valencia", "eu-ES");
        try {
            LocaleContextHolder.setLocale(Locale.forLanguageTag("ca-ES-valencia"));
            assertThat(Language.current()).isEqualTo(Language.CA_ES_VALENCIA);
            LocaleContextHolder.setLocale(Locale.GERMAN);
            assertThat(Language.current()).isEqualTo(Language.ES_ES);
        } finally {
            LocaleContextHolder.resetLocaleContext();
        }
    }
}
