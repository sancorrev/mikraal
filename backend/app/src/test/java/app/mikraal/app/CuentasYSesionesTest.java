package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.pruebas.ConfiguracionDePrueba;
import app.mikraal.app.pruebas.DatosSemilla;
import app.mikraal.app.pruebas.PruebaDeIntegracion;
import app.mikraal.app.pruebas.Tokens;
import app.mikraal.plataforma.id.Ids;
import app.mikraal.plataforma.pruebas.BaseDeDatosDePrueba;
import java.net.http.HttpResponse;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Paquete 02: alta, mi cuenta, contextos, grupo activo, cerrar sesiones y segundo paso del kraal. */
class CuentasYSesionesTest extends PruebaDeIntegracion {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final String VERSION = "BORRADOR-2026-12";

    @Autowired
    ConfiguracionDePrueba.ProveedorFalso proveedor;

    static JsonNode leer(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    static String nuevaPersona(String sujeto, boolean verificado) {
        return Tokens.con(sujeto, sid(), Map.of("email", sujeto.substring(0, 8) + ".nueva@example.com", "email_verified", verificado));
    }

    static String alta(UUID id, boolean mayor, String version) {
        return "{\"id\":\"" + id + "\",\"mayorDeEdad\":" + mayor + ",\"versionCondiciones\":\"" + version + "\"}";
    }

    String token(String clave) {
        return Tokens.de(DatosSemilla.sujeto(clave), sid());
    }

    // --- Condiciones y alta ---

    @Test
    void las_condiciones_vigentes_se_ven_sin_sesion_y_son_un_borrador() throws Exception {
        HttpResponse<String> r = get("/v1/condiciones/vigentes", null);
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(leer(r).path("version").asString()).isEqualTo(VERSION);
        assertThat(leer(r).path("borrador").asBoolean()).isTrue();
    }

    @Test
    void el_alta_crea_la_cuenta_una_vez_publica_el_evento_sin_datos_personales_y_no_da_acceso_a_nada() throws Exception {
        String sujeto = UUID.randomUUID().toString();
        String token = nuevaPersona(sujeto, true);
        problema(get("/v1/cuentas/yo", token), 404, "alta-pendiente");

        UUID id = Ids.nuevo();
        HttpResponse<String> r = enviar("POST", "/v1/cuentas", token, alta(id, true, VERSION));
        assertThat(r.statusCode()).isEqualTo(201);
        assertThat(leer(r).path("id").asString()).isEqualTo(id.toString());
        assertThat(leer(r).path("correo").asString()).endsWith(".nueva@example.com");
        assertThat(leer(r).path("datosCompletos").asBoolean()).isFalse();
        assertThat(leer(r).path("condiciones").path("version").asString()).isEqualTo(VERSION);

        // Idempotente: repetir (incluso con otro id) devuelve la misma cuenta.
        HttpResponse<String> otra = enviar("POST", "/v1/cuentas", token, alta(Ids.nuevo(), true, VERSION));
        assertThat(otra.statusCode()).isEqualTo(200);
        assertThat(leer(otra).path("id").asString()).isEqualTo(id.toString());

        try (Connection c = DriverManager.getConnection(BaseDeDatosDePrueba.url(), "acceso_dueno", "acceso_dueno");
             Statement s = c.createStatement();
             ResultSet rs = s.executeQuery("select count(*), max(sobre::text) from acceso.outbox_cuentas where cuenta_id = '" + id + "'")) {
            rs.next();
            assertThat(rs.getInt(1)).isEqualTo(1);
            assertThat(rs.getString(2)).contains("acceso.cuenta-creada.v1").contains(id.toString())
                    .doesNotContain("@example.com").doesNotContain("tenantid");
        }

        // Crear una cuenta no da acceso a ningún grupo.
        JsonNode contextos = leer(get("/v1/cuentas/yo/contextos", token));
        assertThat(contextos.path("contextos").size()).isZero();
        problema(enviar("PUT", "/v1/sesion/contexto", token, "{\"grupoId\":\"" + DatosSemilla.grupo("brezo") + "\"}"),
                403, "sin-vinculo-en-el-grupo");
    }

    @Test
    void sin_correo_verificado_no_hay_alta() throws Exception {
        String sujeto = UUID.randomUUID().toString();
        String token = nuevaPersona(sujeto, false);
        problema(enviar("POST", "/v1/cuentas", token, alta(Ids.nuevo(), true, VERSION)), 403, "correo-sin-verificar");
        problema(get("/v1/cuentas/yo", token), 404, "alta-pendiente");
    }

    @Test
    void el_alta_exige_mayoria_de_edad_y_las_condiciones_vigentes() throws Exception {
        String token = nuevaPersona(UUID.randomUUID().toString(), true);
        problema(enviar("POST", "/v1/cuentas", token, alta(Ids.nuevo(), false, VERSION)), 400, "mayoria-de-edad-no-confirmada");
        JsonNode n = problema(enviar("POST", "/v1/cuentas", token, alta(Ids.nuevo(), true, "BORRADOR-2025-01")),
                409, "condiciones-desactualizadas");
        assertThat(n.path("versionVigente").asString()).isEqualTo(VERSION);
        problema(enviar("POST", "/v1/cuentas", token, "{\"id\":\"" + Ids.nuevo() + "\"}"), 400, "peticion-no-valida");
        problema(get("/v1/cuentas/yo", token), 404, "alta-pendiente");
    }

    @Test
    void sin_sesion_no_hay_nada_y_un_id_de_otra_cuenta_da_conflicto() throws Exception {
        problema(enviar("POST", "/v1/cuentas", null, alta(Ids.nuevo(), true, VERSION)), 401, "no-autenticado");
        problema(get("/v1/cuentas/yo", null), 401, "no-autenticado");
        problema(get("/v1/cuentas/yo/contextos", null), 401, "no-autenticado");
        problema(enviar("DELETE", "/v1/cuentas/yo/sesiones", null, null), 401, "no-autenticado");
        problema(enviar("PUT", "/v1/sesion/contexto", null, "{\"grupoId\":\"" + Ids.nuevo() + "\"}"), 401, "no-autenticado");
        problema(enviar("PATCH", "/v1/cuentas/yo", null, "{\"nombre\":\"X\"}"), 401, "no-autenticado");

        String token = nuevaPersona(UUID.randomUUID().toString(), true);
        problema(enviar("POST", "/v1/cuentas", token, alta(DatosSemilla.cuentaId("ana"), true, VERSION)), 409, "conflicto");
    }

    @Test
    void una_app_antigua_tambien_recibe_426_en_las_rutas_comunes() throws Exception {
        problema(get("/v1/cuentas/yo", token("ana"), "Mikraal-App", "android/0.1.0"), 426, "version-no-admitida");
    }

    // --- Mis datos ---

    @Test
    void cada_cuenta_ve_y_cambia_solo_sus_datos() throws Exception {
        JsonNode ana = leer(get("/v1/cuentas/yo", token("ana")));
        assertThat(ana.path("correo").asString()).isEqualTo("ana.campos@example.com");
        assertThat(ana.path("nombre").asString()).isEqualTo("Ana");
        long version = ana.path("version").asLong();

        String sujeto = UUID.randomUUID().toString();
        String token = nuevaPersona(sujeto, true);
        enviar("POST", "/v1/cuentas", token, alta(Ids.nuevo(), true, VERSION));
        HttpResponse<String> r = enviar("PATCH", "/v1/cuentas/yo", token,
                "{\"nombre\":\" Rosa \",\"apellidos\":\"Prueba Inventada\",\"telefono\":\"+34 600 000 000\",\"idioma\":\"ca-ES-valencia\"}");
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(leer(r).path("nombre").asString()).isEqualTo("Rosa");
        assertThat(leer(r).path("idioma").asString()).isEqualTo("ca-ES-valencia");
        assertThat(leer(r).path("datosCompletos").asBoolean()).isTrue();
        assertThat(leer(r).path("version").asLong()).isEqualTo(2);

        // Lo de Ana no ha cambiado.
        assertThat(leer(get("/v1/cuentas/yo", token("ana"))).path("version").asLong()).isEqualTo(version);

        problema(enviar("PATCH", "/v1/cuentas/yo", token, "{\"telefono\":\"llámame\"}"), 400, "peticion-no-valida");
        problema(enviar("PATCH", "/v1/cuentas/yo", token, "{\"idioma\":\"fr-FR\"}"), 400, "peticion-no-valida");
        problema(enviar("PATCH", "/v1/cuentas/yo", token, "{}"), 400, "peticion-no-valida");
        problema(enviar("PATCH", "/v1/cuentas/yo", token, "{\"nombre\":\"   \"}"), 400, "peticion-no-valida");
    }

    @Test
    void los_datos_de_cuenta_solo_los_ve_su_cuenta_en_la_base_de_datos() throws Exception {
        try (Connection c = DriverManager.getConnection(BaseDeDatosDePrueba.url(), "acceso_app", "acceso_app")) {
            c.setAutoCommit(false);
            assertThat(contar(c, null)).isZero();
            assertThat(contar(c, DatosSemilla.cuentaId("ana"))).isEqualTo(1);
            try (Statement s = c.createStatement()) {
                s.execute("select set_config('app.cuenta_id', '" + DatosSemilla.cuentaId("ana") + "', true)");
                try (ResultSet rs = s.executeQuery("select correo from acceso.cuenta_datos")) {
                    rs.next();
                    assertThat(rs.getString(1)).isEqualTo("ana.campos@example.com");
                    assertThat(rs.next()).isFalse();
                }
                // Ni con el grupo fijado se ven las de otros.
                s.execute("select set_config('app.cuenta_id', '', true), set_config('app.tenant_id', '" + DatosSemilla.grupo("brezo") + "', true)");
                try (ResultSet rs = s.executeQuery("select count(*) from acceso.cuenta_datos")) {
                    rs.next();
                    assertThat(rs.getInt(1)).isZero();
                }
            }
            c.rollback();
        }
    }

    static int contar(Connection c, UUID cuenta) throws Exception {
        try (Statement s = c.createStatement()) {
            s.execute("select set_config('app.cuenta_id', '" + (cuenta == null ? "" : cuenta) + "', true)");
            try (ResultSet rs = s.executeQuery("select count(*) from acceso.cuenta_datos")) {
                rs.next();
                return rs.getInt(1);
            }
        }
    }

    // --- Contextos y grupo activo ---

    static Map<String, String> contextos(JsonNode n) {
        Map<String, String> r = new java.util.TreeMap<>();
        n.path("contextos").forEach(c -> r.put(c.path("grupoNombre").asString(),
                (c.path("familia").asBoolean() ? "familia" : "") + (c.path("kraal").asBoolean() ? "+kraal" : "")));
        return r;
    }

    @Test
    void cada_cuenta_ve_sus_contextos_y_ninguno_de_otros_grupos() throws Exception {
        assertThat(contextos(leer(get("/v1/cuentas/yo/contextos", token("ana")))))
                .containsExactly(Map.entry("Grupo Scout Brezo 214", "familia"));
        assertThat(contextos(leer(get("/v1/cuentas/yo/contextos", token("carmen")))))
                .containsExactly(Map.entry("Grupo Scout Brezo 214", "familia"), Map.entry("Grupo Scout Drago 77", "+kraal"));
        assertThat(contextos(leer(get("/v1/cuentas/yo/contextos", token("marta")))))
                .containsExactly(Map.entry("Grupo Scout Brezo 214", "+kraal"));
        // Sofía, 18 años en clan: se gestiona a sí misma.
        assertThat(contextos(leer(get("/v1/cuentas/yo/contextos", token("sofia")))))
                .containsExactly(Map.entry("Grupo Scout Brezo 214", "familia"));
        assertThat(contextos(leer(get("/v1/cuentas/yo/contextos", token("tomas")))))
                .containsExactly(Map.entry("Grupo Scout Drago 77", "+kraal"));
    }

    @Test
    void el_grupo_activo_solo_se_fija_donde_hay_vinculo_y_un_grupo_en_la_peticion_no_lo_cambia() throws Exception {
        String sid = sid();
        String ana = Tokens.de(DatosSemilla.sujeto("ana"), sid);
        HttpResponse<String> r = enviar("PUT", "/v1/sesion/contexto", ana, "{\"grupoId\":\"" + DatosSemilla.grupo("brezo") + "\"}");
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(leer(r).path("grupoActivoId").asString()).isEqualTo(DatosSemilla.grupo("brezo").toString());

        problema(enviar("PUT", "/v1/sesion/contexto", ana, "{\"grupoId\":\"" + DatosSemilla.grupo("drago") + "\"}"),
                403, "sin-vinculo-en-el-grupo");
        problema(enviar("PUT", "/v1/sesion/contexto", ana, "{\"grupoId\":\"" + Ids.nuevo() + "\"}"), 403, "sin-vinculo-en-el-grupo");
        problema(enviar("PUT", "/v1/sesion/contexto", ana, "{}"), 400, "peticion-no-valida");

        JsonNode tras = leer(get("/v1/cuentas/yo/contextos?grupoId=" + DatosSemilla.grupo("drago"), ana,
                "X-Grupo", DatosSemilla.grupo("drago").toString()));
        assertThat(tras.path("grupoActivoId").asString()).isEqualTo(DatosSemilla.grupo("brezo").toString());

        // Carmen cambia entre sus dos grupos.
        String sidC = sid();
        String carmen = Tokens.de(DatosSemilla.sujeto("carmen"), sidC);
        assertThat(leer(enviar("PUT", "/v1/sesion/contexto", carmen, "{\"grupoId\":\"" + DatosSemilla.grupo("drago") + "\"}"))
                .path("grupoActivoId").asString()).isEqualTo(DatosSemilla.grupo("drago").toString());
        assertThat(leer(enviar("PUT", "/v1/sesion/contexto", carmen, "{\"grupoId\":\"" + DatosSemilla.grupo("brezo") + "\"}"))
                .path("grupoActivoId").asString()).isEqualTo(DatosSemilla.grupo("brezo").toString());
    }

    // --- Cerrar sesiones ---

    @Test
    void al_cerrar_todas_las_sesiones_las_demas_dejan_de_valer_al_instante_y_se_avisa_al_proveedor() throws Exception {
        String sujeto = UUID.randomUUID().toString();
        String movil = Tokens.con(sujeto, sid(), Map.of("email", "dos.dispositivos@example.com", "email_verified", true));
        String tableta = Tokens.con(sujeto, sid(), Map.of("email", "dos.dispositivos@example.com", "email_verified", true));
        enviar("POST", "/v1/cuentas", movil, alta(Ids.nuevo(), true, VERSION));
        assertThat(get("/v1/cuentas/yo", tableta).statusCode()).isEqualTo(200);

        assertThat(enviar("DELETE", "/v1/cuentas/yo/sesiones", movil, null).statusCode()).isEqualTo(204);
        assertThat(proveedor.cerradas).contains(sujeto);
        problema(get("/v1/cuentas/yo", tableta), 401, "sesion-cerrada");
        problema(get("/v1/cuentas/yo", movil), 401, "sesion-cerrada");

        // Al volver a entrar (sesión nueva) se trabaja con normalidad.
        String nueva = Tokens.con(sujeto, sid(), Map.of("email", "dos.dispositivos@example.com", "email_verified", true));
        assertThat(get("/v1/cuentas/yo", nueva).statusCode()).isEqualTo(200);
        // Las sesiones de otras cuentas siguen abiertas.
        assertThat(get("/v1/cuentas/yo", token("javier")).statusCode()).isEqualTo(200);
    }

    @Test
    void si_el_proveedor_falla_las_sesiones_del_backend_quedan_cerradas_igualmente() throws Exception {
        String sujeto = UUID.randomUUID().toString();
        String a = Tokens.con(sujeto, sid(), Map.of("email", "proveedor.caido@example.com", "email_verified", true));
        enviar("POST", "/v1/cuentas", a, alta(Ids.nuevo(), true, VERSION));
        proveedor.fallar = true;
        try {
            problema(enviar("DELETE", "/v1/cuentas/yo/sesiones", a, null), 503, "no-disponible");
        } finally {
            proveedor.fallar = false;
        }
        problema(get("/v1/cuentas/yo", a), 401, "sesion-cerrada");
    }

    // --- Segundo paso ---

    @Test
    void la_web_del_kraal_exige_el_segundo_paso_tambien_llamando_a_la_api() throws Exception {
        problema(get("/v1/kraal/no-existe", Tokens.de(DatosSemilla.sujeto("marta"), sid())), 403, "segundo-paso-requerido");
        problema(get("/v1/kraal/no-existe", Tokens.con(DatosSemilla.sujeto("marta"), sid(), Map.of("amr", List.of("pwd")))),
                403, "segundo-paso-requerido");
        problema(get("/v1/kraal/no-existe", Tokens.de(DatosSemilla.sujeto("ana"), sid())), 403, "segundo-paso-requerido");
        problema(get("/v1/kraal/no-existe", Tokens.conSegundoPaso(DatosSemilla.sujeto("marta"), sid())), 404, "no-encontrado");

        JsonNode sin = leer(get("/v1/cuentas/yo/contextos", Tokens.de(DatosSemilla.sujeto("marta"), sid())));
        assertThat(sin.path("segundoPasoActivo").asBoolean()).isFalse();
        JsonNode con = leer(get("/v1/cuentas/yo/contextos", Tokens.conSegundoPaso(DatosSemilla.sujeto("marta"), sid())));
        assertThat(con.path("segundoPasoActivo").asBoolean()).isTrue();
        // La app de familias no lo exige.
        problema(get("/v1/familia/no-existe", Tokens.de(DatosSemilla.sujeto("carmen"), sid()), "Mikraal-App", "android/1.0.0"),
                404, "no-encontrado");
    }
}
