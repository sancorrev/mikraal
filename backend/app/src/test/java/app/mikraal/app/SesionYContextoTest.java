package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.acceso.api.Sesiones;
import app.mikraal.acceso.api.SinVinculoEnElGrupo;
import app.mikraal.app.pruebas.DatosSemilla;
import app.mikraal.app.pruebas.PruebaDeIntegracion;
import app.mikraal.app.pruebas.Tokens;
import java.net.http.HttpResponse;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** El grupo activo sale de la sesión en servidor, nunca de la petición. */
class SesionYContextoTest extends PruebaDeIntegracion {

    @Autowired
    Sesiones sesiones;

    @Test
    void sin_grupo_elegido_la_peticion_lleva_la_cuenta_pero_no_grupo() throws Exception {
        HttpResponse<String> r = get("/v1/pruebas/contexto", Tokens.de(DatosSemilla.sujeto("ana"), sid()));
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(r.body()).contains(DatosSemilla.cuentaId("ana").toString()).doesNotContain("tenantId");
    }

    @Test
    void con_grupo_elegido_la_peticion_trabaja_en_ese_grupo() throws Exception {
        String sid = sid();
        String token = Tokens.de(DatosSemilla.sujeto("ana"), sid);
        get("/v1/pruebas/contexto", token);
        sesiones.fijarGrupo(DatosSemilla.cuentaId("ana"), sid, DatosSemilla.grupo("brezo"));

        HttpResponse<String> r = get("/v1/pruebas/contexto", token);
        assertThat(r.body()).contains("\"tenantId\":\"" + DatosSemilla.grupo("brezo") + "\"");
    }

    @Test
    void enviar_otro_grupo_en_la_peticion_no_cambia_el_grupo_activo() throws Exception {
        String sid = sid();
        String token = Tokens.de(DatosSemilla.sujeto("carmen"), sid);
        get("/v1/pruebas/contexto", token);
        sesiones.fijarGrupo(DatosSemilla.cuentaId("carmen"), sid, DatosSemilla.grupo("brezo"));
        UUID drago = DatosSemilla.grupo("drago");

        HttpResponse<String> r = get("/v1/pruebas/contexto?tenantId=" + drago + "&grupo=" + drago, token);
        assertThat(r.body()).contains("\"tenantId\":\"" + DatosSemilla.grupo("brezo") + "\"").doesNotContain(drago.toString());
    }

    @Test
    void una_cuenta_no_puede_fijar_un_grupo_en_el_que_no_tiene_vinculo() throws Exception {
        String sid = sid();
        get("/v1/pruebas/contexto", Tokens.de(DatosSemilla.sujeto("ana"), sid));
        assertThatThrownBy(() -> sesiones.fijarGrupo(DatosSemilla.cuentaId("ana"), sid, DatosSemilla.grupo("drago")))
                .isInstanceOf(SinVinculoEnElGrupo.class);
    }

    @Test
    void una_cuenta_no_puede_fijar_el_grupo_de_la_sesion_de_otra() throws Exception {
        String sidDeAna = sid();
        get("/v1/pruebas/contexto", Tokens.de(DatosSemilla.sujeto("ana"), sidDeAna));
        // Javier también tiene vínculo en Brezo, pero la sesión no es suya.
        assertThatThrownBy(() -> sesiones.fijarGrupo(DatosSemilla.cuentaId("javier"), sidDeAna, DatosSemilla.grupo("brezo")))
                .isInstanceOf(SinVinculoEnElGrupo.class);
    }

    @Test
    void la_persona_con_vinculo_en_dos_grupos_puede_trabajar_en_cada_uno() throws Exception {
        String sid = sid();
        String token = Tokens.de(DatosSemilla.sujeto("carmen"), sid);
        get("/v1/pruebas/contexto", token);
        sesiones.fijarGrupo(DatosSemilla.cuentaId("carmen"), sid, DatosSemilla.grupo("drago"));
        assertThat(get("/v1/pruebas/contexto", token).body()).contains(DatosSemilla.grupo("drago").toString());
        sesiones.fijarGrupo(DatosSemilla.cuentaId("carmen"), sid, DatosSemilla.grupo("brezo"));
        assertThat(get("/v1/pruebas/contexto", token).body()).contains(DatosSemilla.grupo("brezo").toString());
    }

    @Test
    void un_sujeto_sin_cuenta_de_mikraal_no_tiene_cuenta_ni_grupo() throws Exception {
        HttpResponse<String> r = get("/v1/pruebas/contexto", Tokens.de(UUID.randomUUID().toString(), sid()));
        assertThat(r.statusCode()).isEqualTo(200);
        // Ni cuenta ni grupo: solo el idioma de la petición, que no depende de la sesión.
        assertThat(r.body()).isEqualTo("{\"idioma\":\"es-ES\"}");
    }
}
