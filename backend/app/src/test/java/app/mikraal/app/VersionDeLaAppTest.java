package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.pruebas.DatosSemilla;
import app.mikraal.app.pruebas.PruebaDeIntegracion;
import app.mikraal.app.pruebas.Tokens;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/**
 * Hay apps instaladas que no se actualizan: toda /v1/familia/** exige la cabecera Mikraal-App y rechaza las
 * versiones anteriores a la mínima con 426, antes incluso de mirar la sesión, para que una app sin sesión
 * también enseñe la pantalla de actualización. Mínimas en local: android 1.0.0, ios 1.0.0.
 */
class VersionDeLaAppTest extends PruebaDeIntegracion {

    static final String CABECERA = "Mikraal-App";

    @Test
    void una_version_anterior_a_la_minima_recibe_426_con_la_version_minima_aunque_no_haya_sesion() throws Exception {
        JsonNode n = problema(get("/v1/familia/inicio", null, CABECERA, "android/0.9.9"), 426, "version-no-admitida");
        assertThat(n.path("plataforma").asString()).isEqualTo("android");
        assertThat(n.path("versionMinima").asString()).isEqualTo("1.0.0");

        JsonNode ios = problema(get("/v1/familia/inicio", null, CABECERA, "ios/0.10.0"), 426, "version-no-admitida");
        assertThat(ios.path("plataforma").asString()).isEqualTo("ios");
    }

    @Test
    void una_version_previa_de_la_minima_no_se_admite() throws Exception {
        problema(get("/v1/familia/inicio", null, CABECERA, "android/1.0.0-beta.2"), 426, "version-no-admitida");
    }

    @Test
    void sin_cabecera_o_mal_formada_recibe_version_app_requerida() throws Exception {
        problema(get("/v1/familia/inicio", null), 400, "version-app-requerida");
        for (String mala : new String[] {"web/1.0.0", "android", "android/1.0", "android/uno.dos.tres", " "}) {
            problema(get("/v1/familia/inicio", null, CABECERA, mala), 400, "version-app-requerida");
        }
    }

    @Test
    void con_una_version_admitida_la_peticion_sigue_a_la_sesion() throws Exception {
        problema(get("/v1/familia/inicio", null, CABECERA, "android/1.0.0"), 401, "no-autenticado");
        problema(get("/v1/familia/inicio", null, CABECERA, "ios/12.3.0+build.7"), 401, "no-autenticado");
        String token = Tokens.de(DatosSemilla.sujeto("ana"), sid());
        problema(get("/v1/familia/no-existe", token, CABECERA, "android/1.10.0"), 404, "no-encontrado");
    }

    @Test
    void la_web_del_kraal_y_lo_comun_no_llevan_cabecera_de_version() throws Exception {
        assertThat(get("/salud", null).statusCode()).isEqualTo(200);
        problema(get("/v1/kraal/inicio", null), 401, "no-autenticado");
    }
}
