package app.mikraal.plataforma.idioma;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Locale;
import org.junit.jupiter.api.Test;
import org.springframework.context.i18n.LocaleContextHolder;

class IdiomaTest {

    final CatalogoDeTextos textos = new CatalogoDeTextos();

    @Test
    void en_valenciano_un_texto_sin_traducir_cae_al_catalan_y_si_no_existe_al_castellano() {
        assertThat(textos.texto("prueba", "saludo", Idioma.CA_ES_VALENCIA, "Ana")).isEqualTo("Hola, Ana (valencià)");
        assertThat(textos.texto("prueba", "despedida", Idioma.CA_ES_VALENCIA)).isEqualTo("Fins aviat");
        assertThat(textos.texto("prueba", "solo_castellano", Idioma.CA_ES_VALENCIA)).isEqualTo("Solo en castellano");
    }

    @Test
    void cualquier_otro_idioma_cae_directamente_al_castellano() {
        assertThat(textos.texto("prueba", "saludo", Idioma.EU_ES, "Ana")).isEqualTo("Kaixo, Ana");
        assertThat(textos.texto("prueba", "despedida", Idioma.EU_ES)).isEqualTo("Hasta pronto");
        assertThat(textos.texto("prueba", "despedida", Idioma.CA_ES)).isEqualTo("Fins aviat");
        assertThat(textos.texto("prueba", "solo_castellano", Idioma.CA_ES)).isEqualTo("Solo en castellano");
    }

    @Test
    void una_clave_que_no_existe_en_castellano_es_un_error_y_no_se_inventa() {
        assertThatThrownBy(() -> textos.texto("prueba", "no_existe", Idioma.ES_ES)).isInstanceOf(TextoInexistente.class);
        // Aunque esté en otro idioma: el castellano es la referencia.
        assertThatThrownBy(() -> textos.texto("prueba", "sobrante", Idioma.EU_ES)).isInstanceOf(TextoInexistente.class);
        assertThat(textos.clavesSinCastellano("prueba")).containsExactly("eu-ES:sobrante");
    }

    @Test
    void los_catalogos_del_producto_tienen_todo_en_castellano() {
        // Los catálogos de src/main/resources/textos que existan: ninguna clave fuera del castellano.
        for (String catalogo : textos.catalogos()) {
            if (!catalogo.equals("prueba")) {
                assertThat(textos.clavesSinCastellano(catalogo)).as(catalogo).isEmpty();
            }
        }
        assertThat(textos.catalogos()).contains("prueba");
    }

    @Test
    void resuelve_accept_language_con_la_regla_de_caida() {
        assertThat(Idioma.deAcceptLanguage("ca-ES-valencia")).isEqualTo(Idioma.CA_ES_VALENCIA);
        assertThat(Idioma.deAcceptLanguage("ca-valencia")).isEqualTo(Idioma.CA_ES_VALENCIA);
        assertThat(Idioma.deAcceptLanguage("CA-es")).isEqualTo(Idioma.CA_ES);
        assertThat(Idioma.deAcceptLanguage("eu")).isEqualTo(Idioma.EU_ES);
        assertThat(Idioma.deAcceptLanguage("es-MX")).isEqualTo(Idioma.ES_ES);
        assertThat(Idioma.deAcceptLanguage("pt-PT, gl;q=0.9")).isEqualTo(Idioma.ES_ES);
        assertThat(Idioma.deAcceptLanguage("en;q=1, ca;q=0.2, eu;q=0.4")).isEqualTo(Idioma.EU_ES);
        assertThat(Idioma.deAcceptLanguage("eu;q=0, ca")).isEqualTo(Idioma.CA_ES);
        assertThat(Idioma.deAcceptLanguage(null)).isEqualTo(Idioma.ES_ES);
        assertThat(Idioma.deAcceptLanguage(";;q=x,,")).isEqualTo(Idioma.ES_ES);
    }

    @Test
    void la_etiqueta_ida_y_vuelta_y_el_idioma_actual() {
        for (Idioma i : Idioma.values()) {
            assertThat(Idioma.deEtiqueta(i.etiqueta())).contains(i);
            assertThat(Idioma.de(i.locale())).isEqualTo(i);
        }
        assertThat(Idioma.deEtiqueta("fr-FR")).isEmpty();
        assertThat(List.of(Idioma.values())).extracting(Idioma::etiqueta)
                .containsExactly("es-ES", "ca-ES", "ca-ES-valencia", "eu-ES");
        try {
            LocaleContextHolder.setLocale(Locale.forLanguageTag("ca-ES-valencia"));
            assertThat(Idioma.actual()).isEqualTo(Idioma.CA_ES_VALENCIA);
            LocaleContextHolder.setLocale(Locale.GERMAN);
            assertThat(Idioma.actual()).isEqualTo(Idioma.ES_ES);
        } finally {
            LocaleContextHolder.resetLocaleContext();
        }
    }
}
