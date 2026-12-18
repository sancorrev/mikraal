package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.pruebas.DatosSemilla;
import app.mikraal.app.pruebas.PruebaDeIntegracion;
import app.mikraal.app.pruebas.Tokens;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/** El idioma de la petición sale de Accept-Language y siempre es uno de los cuatro admitidos. */
class IdiomaDeLaPeticionTest extends PruebaDeIntegracion {

    String idioma(String acceptLanguage) throws Exception {
        String token = Tokens.de(DatosSemilla.sujeto("ana"), sid());
        var r = acceptLanguage == null ? get("/v1/pruebas/contexto", token)
                : get("/v1/pruebas/contexto", token, "Accept-Language", acceptLanguage);
        assertThat(r.statusCode()).isEqualTo(200);
        return JsonMapper.builder().build().readTree(r.body()).path("idioma").asString();
    }

    @Test
    void cada_idioma_admitido_se_respeta() throws Exception {
        assertThat(idioma("es-ES")).isEqualTo("es-ES");
        assertThat(idioma("ca-ES")).isEqualTo("ca-ES");
        assertThat(idioma("ca-ES-valencia")).isEqualTo("ca-ES-valencia");
        assertThat(idioma("eu-ES")).isEqualTo("eu-ES");
    }

    @Test
    void sin_idioma_o_con_uno_no_admitido_es_castellano() throws Exception {
        assertThat(idioma(null)).isEqualTo("es-ES");
        assertThat(idioma("gl-ES")).isEqualTo("es-ES");
        assertThat(idioma("en-GB,fr;q=0.8")).isEqualTo("es-ES");
        assertThat(idioma("no es una etiqueta;;q=x")).isEqualTo("es-ES");
    }

    @Test
    void se_elige_el_primero_admitido_por_preferencia() throws Exception {
        assertThat(idioma("fr-FR, eu;q=0.9, es;q=0.8")).isEqualTo("eu-ES");
        assertThat(idioma("es;q=0.5, ca-ES-valencia;q=0.9")).isEqualTo("ca-ES-valencia");
        assertThat(idioma("ca")).isEqualTo("ca-ES");
    }
}
