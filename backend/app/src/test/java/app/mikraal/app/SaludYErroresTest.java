package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.pruebas.DatosSemilla;
import app.mikraal.app.pruebas.PruebaDeIntegracion;
import app.mikraal.app.pruebas.Tokens;
import java.net.http.HttpResponse;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class SaludYErroresTest extends PruebaDeIntegracion {

    @Test
    void salud_responde_sin_sesion() throws Exception {
        HttpResponse<String> r = get("/salud", null);
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(r.headers().firstValue("Content-Type")).hasValueSatisfying(v -> assertThat(v).startsWith("application/json"));
        assertThat(r.body()).isEqualTo("{\"estado\":\"ok\"}");
    }

    @Test
    void un_fallo_devuelve_problem_json_sin_trazas_ni_mensaje_interno() throws Exception {
        HttpResponse<String> r = get("/v1/pruebas/fallo", Tokens.de(DatosSemilla.sujeto("ana"), sid()));
        assertThat(r.statusCode()).isEqualTo(500);
        assertThat(r.headers().firstValue("Content-Type")).hasValue("application/problem+json");
        assertThat(r.body()).contains("\"codigo\":\"error-interno\"").contains("\"id\":\"")
                .doesNotContain("Lucía").doesNotContain("IllegalStateException").doesNotContain("at app.mikraal")
                .doesNotContain("trace").doesNotContain("exception");
    }

    @Test
    void sin_token_responde_401_en_problem_json() throws Exception {
        HttpResponse<String> r = get("/v1/pruebas/contexto", null);
        assertThat(r.statusCode()).isEqualTo(401);
        assertThat(r.headers().firstValue("Content-Type")).hasValue("application/problem+json");
        assertThat(r.body()).contains("\"codigo\":\"no-autenticado\"");
    }

    @Test
    void un_token_de_otro_emisor_otra_audiencia_o_caducado_no_vale() throws Exception {
        String sujeto = DatosSemilla.sujeto("ana");
        Instant luego = Instant.now().plusSeconds(300);
        for (String token : new String[] {
            Tokens.firmar(sujeto, sid(), "https://otro.emisor/realms/mikraal", Tokens.AUDIENCIA, luego),
            Tokens.firmar(sujeto, sid(), Tokens.EMISOR, "otra-api", luego),
            Tokens.firmar(sujeto, sid(), Tokens.EMISOR, Tokens.AUDIENCIA, Instant.now().minusSeconds(600)),
            "no.es.un.token"}) {
            HttpResponse<String> r = get("/v1/pruebas/contexto", token);
            assertThat(r.statusCode()).isEqualTo(401);
            assertThat(r.body()).contains("\"codigo\":\"no-autenticado\"");
        }
    }

    @Test
    void una_ruta_que_no_existe_responde_404_en_problem_json() throws Exception {
        HttpResponse<String> r = get("/v1/familia/no-existe", Tokens.de(DatosSemilla.sujeto("ana"), sid()));
        assertThat(r.statusCode()).isEqualTo(404);
        assertThat(r.headers().firstValue("Content-Type")).hasValue("application/problem+json");
        assertThat(r.body()).contains("\"codigo\":\"no-encontrado\"");
    }

    @Test
    void el_reloj_se_puede_mover_en_local() throws Exception {
        HttpResponse<String> r = enviar("PUT", "/v1/dev/reloj", null, "{\"ahora\":\"2032-06-15T10:00:00Z\"}");
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(r.body()).contains("2032-06-15T10:00");
        assertThat(enviar("DELETE", "/v1/dev/reloj", null, null).body()).contains("\"desfaseSegundos\":0");
    }
}
