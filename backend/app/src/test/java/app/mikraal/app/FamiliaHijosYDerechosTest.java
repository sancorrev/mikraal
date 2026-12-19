package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.acceso.api.Objeto;
import app.mikraal.acceso.api.Permisos;
import app.mikraal.acceso.api.Relaciones;
import app.mikraal.app.pruebas.DatosSemilla;
import app.mikraal.app.pruebas.PruebaDeIntegracion;
import app.mikraal.app.pruebas.Tokens;
import app.mikraal.grupo.api.RevisionDeMayorias;
import app.mikraal.plataforma.id.Ids;
import app.mikraal.plataforma.pruebas.BaseDeDatosDePrueba;
import app.mikraal.plataforma.reloj.RelojAjustable;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Paquete 03: invitaciones, hijos, derechos de los tutores, titulares de 18 a 21 años y censo del kraal.
 * Lo que cambia datos trabaja con familias nuevas dadas de alta en la prueba, para no tocar la semilla.
 */
class FamiliaHijosYDerechosTest extends PruebaDeIntegracion {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final String TODOS = "[\"ver\",\"documentar\",\"firmar\",\"pagar\",\"avisos\",\"recoger\"]";
    static final UUID BREZO = DatosSemilla.grupo("brezo");
    static final UUID DRAGO = DatosSemilla.grupo("drago");

    @Autowired
    Permisos permisos;

    @Autowired
    Clock reloj;

    @Autowired
    RevisionDeMayorias mayorias;

    @AfterEach
    void restablecerReloj() {
        ((RelojAjustable) reloj).restablecer();
    }

    // --- Ayudas ----------------------------------------------------------------------------------------------

    static JsonNode leer(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    /** Petición de la app de familias (con Mikraal-App). */
    HttpResponse<String> app(String metodo, String ruta, String token, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + puerto + ruta))
                .method(metodo, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json))
                .header("Content-Type", "application/json").header("Mikraal-App", "android/1.0.0");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    /** Sesión de una persona de la semilla con el grupo activo fijado. */
    String sesion(String clave, UUID grupo, boolean segundoPaso) throws Exception {
        String sujeto = DatosSemilla.sujeto(clave);
        String token = segundoPaso ? Tokens.conSegundoPaso(sujeto, sid()) : Tokens.de(sujeto, sid());
        fijar(token, grupo);
        return token;
    }

    void fijar(String token, UUID grupo) throws Exception {
        assertThat(enviar("PUT", "/v1/sesion/contexto", token, "{\"grupoId\":\"" + grupo + "\"}").statusCode()).isEqualTo(200);
    }

    /** Persona adulta nueva con su cuenta de mikraal y su correo verificado. */
    record Nueva(String sujeto, String correo, String token) {
        String nuevaSesion() {
            return Tokens.con(sujeto, sid(), Map.of("email", correo, "email_verified", true));
        }
    }

    Nueva cuentaNueva() throws Exception {
        String sujeto = UUID.randomUUID().toString();
        String correo = "fam-" + sujeto.substring(0, 8) + "@example.com";
        String token = Tokens.con(sujeto, sid(), Map.of("email", correo, "email_verified", true));
        HttpResponse<String> r = enviar("POST", "/v1/cuentas", token,
                "{\"id\":\"" + Ids.nuevo() + "\",\"mayorDeEdad\":true,\"versionCondiciones\":\"BORRADOR-2026-12\"}");
        assertThat(r.statusCode()).isEqualTo(201);
        return new Nueva(sujeto, correo, token);
    }

    record Familia(UUID educando, List<UUID> tutores) {
    }

    /** Alta manual por la secretaría (Pablo) de un educando con sus tutores, todos con todos los derechos. */
    Familia alta(String seccion, LocalDate nacimiento, int tutores) throws Exception {
        UUID educando = Ids.nuevo();
        List<UUID> ids = new ArrayList<>();
        StringBuilder t = new StringBuilder();
        for (int i = 0; i < tutores; i++) {
            UUID id = Ids.nuevo();
            ids.add(id);
            t.append(i == 0 ? "" : ",").append("{\"id\":\"").append(id).append("\",\"nombre\":\"Tutor").append(i)
                    .append("\",\"apellidos\":\"Prueba Inventada\",\"parentesco\":\"").append(i == 0 ? "madre" : "padre")
                    .append("\",\"derechos\":").append(TODOS).append("}");
        }
        String cuerpo = "{\"id\":\"" + educando + "\",\"nombre\":\"Alba\",\"apellidos\":\"Prueba Inventada\",\"fechaNacimiento\":\""
                + nacimiento + "\",\"seccionId\":\"" + DatosSemilla.seccion("brezo", seccion) + "\",\"tutores\":[" + t + "]}";
        HttpResponse<String> r = enviar("POST", "/v1/kraal/educandos", sesion("pablo", BREZO, true), cuerpo);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return new Familia(educando, ids);
    }

    UUID invitar(UUID persona, String correo) throws Exception {
        UUID id = Ids.nuevo();
        HttpResponse<String> r = enviar("POST", "/v1/kraal/invitaciones", sesion("pablo", BREZO, true),
                "{\"invitaciones\":[{\"id\":\"" + id + "\",\"personaId\":\"" + persona + "\",\"correo\":\"" + correo + "\"}]}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return id;
    }

    HttpResponse<String> aceptar(String token, UUID invitacion) throws Exception {
        return enviar("POST", "/v1/invitaciones/aceptar", token, "{\"invitacionId\":\"" + invitacion + "\"}");
    }

    UUID cuentaDe(String sujeto) throws Exception {
        try (Connection c = DriverManager.getConnection(BaseDeDatosDePrueba.url(), "acceso_dueno", "acceso_dueno");
             Statement s = c.createStatement();
             ResultSet rs = s.executeQuery("select id from acceso.cuenta where idp_sujeto = '" + sujeto + "'")) {
            rs.next();
            return rs.getObject(1, UUID.class);
        }
    }

    HttpResponse<String> derechos(String token, UUID educando, UUID tutor, String derechos, String motivo) throws Exception {
        return enviar("PUT", "/v1/kraal/educandos/" + educando + "/tutores/" + tutor + "/derechos", token,
                "{\"derechos\":" + derechos + ",\"motivo\":\"" + motivo + "\"}");
    }

    static List<String> nombres(JsonNode lista, String campo) {
        List<String> r = new ArrayList<>();
        lista.forEach(n -> r.add(n.path(campo).asString()));
        return r;
    }

    // --- Hijos ----------------------------------------------------------------------------------------------

    @Test
    void ana_ve_a_lucia_y_a_mario_y_a_nadie_mas_y_no_ve_el_contacto_del_otro_tutor() throws Exception {
        String ana = sesion("ana", BREZO, false);
        JsonNode hijos = leer(app("GET", "/v1/familia/hijos", ana, null)).path("hijos");
        assertThat(nombres(hijos, "nombre")).containsExactly("Lucía", "Mario");
        assertThat(hijos.get(0).path("misDerechos").toString()).isEqualTo(TODOS);

        HttpResponse<String> r = app("GET", "/v1/familia/hijos/" + DatosSemilla.persona("brezo", "lucia"), ana, null);
        assertThat(r.statusCode()).isEqualTo(200);
        JsonNode ficha = leer(r);
        assertThat(ficha.path("seccion").path("tipo").asString()).isEqualTo("tropa");
        assertThat(ficha.path("enElGrupoDesde").asString()).isEqualTo("2026–27");
        assertThat(ficha.path("mayorDeEdad").asBoolean()).isFalse();
        assertThat(nombres(ficha.path("tutores"), "nombre")).containsExactly("Ana", "Javier");
        assertThat(nombres(ficha.path("autorizadosARecoger"), "nombre")).containsExactly("Ana", "Javier");
        // Nunca el contacto de otro tutor: ni correo ni teléfono.
        assertThat(r.body()).doesNotContain("@example.com").doesNotContain("telefono").doesNotContain("correo");
    }

    @Test
    void pedir_el_hijo_de_otra_familia_o_de_otro_grupo_responde_igual_que_uno_que_no_existe() throws Exception {
        String ana = sesion("ana", BREZO, false);
        JsonNode hugo = problema(app("GET", "/v1/familia/hijos/" + DatosSemilla.persona("brezo", "hugo"), ana, null), 404, "no-encontrado");
        JsonNode noa = problema(app("GET", "/v1/familia/hijos/" + DatosSemilla.persona("drago", "noa"), ana, null), 404, "no-encontrado");
        JsonNode nadie = problema(app("GET", "/v1/familia/hijos/" + UUID.randomUUID(), ana, null), 404, "no-encontrado");
        assertThat(hugo.toString()).isEqualTo(nadie.toString().replace(nadie.path("instance").asString(), hugo.path("instance").asString()));
        assertThat(noa.path("codigo")).isEqualTo(nadie.path("codigo"));
        // Iván (Drago) no ve nada de Brezo.
        String ivan = sesion("ivan", DRAGO, false);
        assertThat(nombres(leer(app("GET", "/v1/familia/hijos", ivan, null)).path("hijos"), "nombre")).containsExactly("Noa");
        problema(app("GET", "/v1/familia/hijos/" + DatosSemilla.persona("brezo", "lucia"), ivan, null), 404, "no-encontrado");
        // Sin sesión, nada; sin grupo activo, tampoco.
        problema(app("GET", "/v1/familia/hijos", null, null), 401, "no-autenticado");
        problema(app("GET", "/v1/familia/hijos", Tokens.de(DatosSemilla.sujeto("ana"), sid()), null), 409, "sin-grupo-activo");
    }

    @Test
    void quien_es_familia_en_brezo_y_scouter_en_drago_cambia_de_contexto_sin_mezclar_nada() throws Exception {
        String sujeto = DatosSemilla.sujeto("carmen");
        String token = Tokens.conSegundoPaso(sujeto, sid());
        fijar(token, BREZO);
        assertThat(nombres(leer(app("GET", "/v1/familia/hijos", token, null)).path("hijos"), "nombre")).containsExactly("Hugo");
        problema(get("/v1/kraal/educandos", token), 403, "sin-permiso");
        fijar(token, DRAGO);
        assertThat(leer(app("GET", "/v1/familia/hijos", token, null)).path("hijos").size()).isZero();
        JsonNode censo = leer(get("/v1/kraal/educandos", token)).path("educandos");
        // Scouter de la manada de Drago: solo la manada de Drago.
        assertThat(nombres(censo, "nombre")).containsExactly("Noa");
        problema(get("/v1/kraal/educandos/" + DatosSemilla.persona("brezo", "hugo"), token), 404, "no-encontrado");
    }

    // --- Invitaciones, derechos y permisos ---------------------------------------------------------------------

    @Test
    void una_familia_nueva_acepta_su_invitacion_y_la_coordinacion_retira_derechos_con_efecto_inmediato() throws Exception {
        Familia f = alta("tropa", LocalDate.of(2013, 4, 2), 2);
        Nueva madre = cuentaNueva();
        Nueva padre = cuentaNueva();
        Nueva otra = cuentaNueva();
        UUID invMadre = invitar(f.tutores().get(0), madre.correo().toUpperCase());
        UUID invPadre = invitar(f.tutores().get(1), padre.correo());

        // La invitación aparece sola al entrar con ese correo, con el grupo y los hijos a los que vincula.
        JsonNode pendientes = leer(get("/v1/invitaciones", madre.token())).path("invitaciones");
        assertThat(nombres(pendientes, "id")).contains(invMadre.toString());
        JsonNode p = pendientes.get(nombres(pendientes, "id").indexOf(invMadre.toString()));
        assertThat(p.path("grupoNombre").asString()).isEqualTo("Grupo Scout Brezo 214");
        assertThat(p.path("tipo").asString()).isEqualTo("tutor");
        assertThat(nombres(p.path("personas"), "personaId")).containsExactly(f.educando().toString());
        assertThat(leer(get("/v1/invitaciones", otra.token())).path("invitaciones").size()).isZero();
        // Sin correo verificado no se ven ni se aceptan.
        String sinVerificar = Tokens.con(madre.sujeto(), sid(), Map.of("email", madre.correo(), "email_verified", false));
        problema(get("/v1/invitaciones", sinVerificar), 403, "correo-sin-verificar");
        problema(aceptar(sinVerificar, invMadre), 403, "correo-sin-verificar");

        // Abierta con otro correo: no vincula y lo explica, sin decir cuál.
        JsonNode deOtro = problema(aceptar(otra.token(), invMadre), 403, "invitacion-de-otro-correo");
        assertThat(deOtro.toString()).doesNotContain(madre.correo());
        problema(aceptar(otra.token(), UUID.randomUUID()), 404, "no-encontrado");

        HttpResponse<String> ok = aceptar(madre.token(), invMadre);
        assertThat(ok.statusCode()).as(ok.body()).isEqualTo(200);
        assertThat(leer(ok).path("grupoId").asString()).isEqualTo(BREZO.toString());
        problema(aceptar(madre.token(), invMadre), 409, "invitacion-usada");
        assertThat(aceptar(padre.token(), invPadre).statusCode()).isEqualTo(200);

        // Ya en el grupo: ve a su hija, y solo a ella.
        String sMadre = madre.nuevaSesion();
        fijar(sMadre, BREZO);
        assertThat(nombres(leer(app("GET", "/v1/familia/hijos", sMadre, null)).path("hijos"), "id"))
                .containsExactly(f.educando().toString());
        // El vínculo creado por el consumidor de acceso es solo de Brezo: Drago sigue cerrado.
        problema(enviar("PUT", "/v1/sesion/contexto", sMadre, "{\"grupoId\":\"" + DRAGO + "\"}"), 403, "sin-vinculo-en-el-grupo");
        assertThat(permisos.puede(cuentaDe(madre.sujeto()), Relaciones.PUEDE_VER,
                Objeto.educando(DatosSemilla.persona("drago", "noa")))).isFalse();
        String sPadre = padre.nuevaSesion();
        fijar(sPadre, BREZO);
        assertThat(app("GET", "/v1/familia/hijos/" + f.educando(), sPadre, null).statusCode()).isEqualTo(200);

        // Permisos sobre los derechos: ni la coordinación de sección, ni la secretaría, ni otro grupo.
        problema(derechos(sesion("irene", BREZO, true), f.educando(), f.tutores().get(1), "[]", "Custodia"), 403, "sin-permiso");
        problema(derechos(sesion("pablo", BREZO, true), f.educando(), f.tutores().get(1), "[]", "Custodia"), 403, "sin-permiso");
        problema(derechos(sesion("tomas", DRAGO, true), f.educando(), f.tutores().get(1), "[]", "Custodia"), 404, "no-encontrado");
        problema(derechos(sesion("marta", BREZO, true), f.educando(), f.tutores().get(1), "[\"volar\"]", "Custodia"), 400, "peticion-no-valida");
        problema(enviar("PUT", "/v1/kraal/educandos/" + f.educando() + "/tutores/" + f.tutores().get(1) + "/derechos",
                sesion("marta", BREZO, true), "{\"derechos\":[]}"), 400, "peticion-no-valida");

        // La coordinación retira «ver» al padre: ve el nombre y la sección, y el servidor rechaza la ficha.
        String marta = sesion("marta", BREZO, true);
        HttpResponse<String> cambio = derechos(marta, f.educando(), f.tutores().get(1),
                "[\"documentar\",\"pagar\",\"avisos\"]", "Sentencia de custodia 12/2026");
        assertThat(cambio.statusCode()).as(cambio.body()).isEqualTo(200);
        UUID cuentaPadre = cuentaDe(padre.sujeto());
        // Al volver la operación ya no puede: sin ventana abierta, aunque tuviera la pantalla abierta.
        assertThat(permisos.puede(cuentaPadre, Relaciones.PUEDE_VER, Objeto.educando(f.educando()))).isFalse();
        assertThat(permisos.puede(cuentaPadre, Relaciones.PUEDE_FIRMAR, Objeto.educando(f.educando()))).isFalse();
        assertThat(permisos.puede(cuentaPadre, Relaciones.PUEDE_PAGAR, Objeto.educando(f.educando()))).isTrue();
        JsonNode lista = leer(app("GET", "/v1/familia/hijos", sPadre, null)).path("hijos");
        assertThat(lista.get(0).path("seccion").path("tipo").asString()).isEqualTo("tropa");
        assertThat(lista.get(0).path("misDerechos").toString()).isEqualTo("[\"documentar\",\"pagar\",\"avisos\"]");
        JsonNode sinVer = problema(app("GET", "/v1/familia/hijos/" + f.educando(), sPadre, null), 403, "sin-derecho");
        assertThat(sinVer.path("derecho").asString()).isEqualTo("ver");

        // Queda quién, cuándo, antes, después y motivo.
        JsonNode ficha = leer(cambio);
        JsonNode ultimo = ficha.path("historialDeDerechos").get(0);
        assertThat(ultimo.path("tutorId").asString()).isEqualTo(f.tutores().get(1).toString());
        assertThat(ultimo.path("antes").toString()).isEqualTo(TODOS);
        assertThat(ultimo.path("despues").toString()).isEqualTo("[\"documentar\",\"pagar\",\"avisos\"]");
        assertThat(ultimo.path("motivo").asString()).isEqualTo("Sentencia de custodia 12/2026");
        assertThat(ultimo.path("origen").asString()).isEqualTo("coordinacion");
        assertThat(ultimo.path("porCuentaId").asString()).isEqualTo(DatosSemilla.cuentaId("marta").toString());
        assertThat(ultimo.path("en").isMissingNode()).isFalse();
        assertThat(nombres(ficha.path("tutores"), "estadoApp")).containsOnly("activa");

        // El evento no lleva nombres, correos ni motivo.
        {
            assertThat(outbox("select string_agg(tipo || ' ' || sobre::text, ' ') from grupo.outbox where tipo in "
                    + "('grupo.derechos-tutor-cambiados.v1','grupo.tutor-vinculado.v1') and sobre::text like '%" + f.educando() + "%'")).contains("grupo.tutor-vinculado.v1").contains("grupo.derechos-tutor-cambiados.v1")
                    .doesNotContain("Tutor0").doesNotContain("@example.com").doesNotContain("Sentencia").doesNotContain("Alba");
        }

        // Ya vinculados, no se les puede invitar otra vez.
        problema(enviar("POST", "/v1/kraal/invitaciones", sesion("pablo", BREZO, true), "{\"invitaciones\":[{\"id\":\""
                + Ids.nuevo() + "\",\"personaId\":\"" + f.tutores().get(0) + "\",\"correo\":\"x@example.com\"}]}"), 409, "conflicto");
    }

    @Test
    void una_invitacion_anulada_caducada_o_rechazada_no_vincula() throws Exception {
        Familia f = alta("manada", LocalDate.of(2017, 1, 9), 1);
        Nueva tutor = cuentaNueva();
        UUID tutorId = f.tutores().get(0);

        UUID primera = invitar(tutorId, tutor.correo());
        // Reenviar anula la pendiente.
        UUID segunda = invitar(tutorId, tutor.correo());
        problema(aceptar(tutor.token(), primera), 410, "invitacion-anulada");
        // Anular a mano: solo la secretaría o la coordinación de grupo.
        problema(enviar("DELETE", "/v1/kraal/invitaciones/" + segunda, sesion("irene", BREZO, true), null), 403, "sin-permiso");
        problema(enviar("DELETE", "/v1/kraal/invitaciones/" + segunda, sesion("tomas", DRAGO, true), null), 404, "no-encontrado");
        assertThat(enviar("DELETE", "/v1/kraal/invitaciones/" + segunda, sesion("marta", BREZO, true), null).statusCode()).isEqualTo(204);
        problema(aceptar(tutor.token(), segunda), 410, "invitacion-anulada");

        // A los 14 días caduca.
        UUID tercera = invitar(tutorId, tutor.correo());
        ((RelojAjustable) reloj).fijar(reloj.instant().plus(Duration.ofDays(15)));
        problema(aceptar(tutor.token(), tercera), 410, "invitacion-caducada");
        ((RelojAjustable) reloj).restablecer();

        // «No son mis hijos»: no vincula y la secretaría lo ve.
        UUID cuarta = invitar(tutorId, tutor.correo());
        assertThat(enviar("POST", "/v1/invitaciones/rechazar", tutor.token(), "{\"invitacionId\":\"" + cuarta + "\"}").statusCode())
                .isEqualTo(204);
        problema(aceptar(tutor.token(), cuarta), 409, "invitacion-usada");
        JsonNode ficha = leer(get("/v1/kraal/educandos/" + f.educando(), sesion("pablo", BREZO, true)));
        assertThat(ficha.path("tutores").get(0).path("estadoApp").asString()).isEqualTo("invitacion-rechazada");
        assertThat(ficha.path("invitaciones").get(0).path("estado").asString()).isEqualTo("rechazada");
        String sTutor = tutor.nuevaSesion();
        problema(enviar("PUT", "/v1/sesion/contexto", sTutor, "{\"grupoId\":\"" + BREZO + "\"}"), 403, "sin-vinculo-en-el-grupo");

        // Invitar exige permiso: ni la coordinación de sección ni una familia.
        problema(enviar("POST", "/v1/kraal/invitaciones", sesion("irene", BREZO, true), "{\"invitaciones\":[{\"id\":\""
                + Ids.nuevo() + "\",\"personaId\":\"" + tutorId + "\",\"correo\":\"x@example.com\"}]}"), 403, "sin-permiso");
        problema(enviar("POST", "/v1/kraal/invitaciones", sesion("tomas", DRAGO, true), "{\"invitaciones\":[{\"id\":\""
                + Ids.nuevo() + "\",\"personaId\":\"" + tutorId + "\",\"correo\":\"x@example.com\"}]}"), 404, "no-encontrado");
        problema(enviar("POST", "/v1/kraal/invitaciones", sesion("pablo", BREZO, true), "{\"invitaciones\":[{\"id\":\""
                + Ids.nuevo() + "\",\"personaId\":\"" + tutorId + "\",\"correo\":\"no-es-un-correo\"}]}"), 400, "peticion-no-valida");
        problema(enviar("POST", "/v1/kraal/invitaciones", null, "{\"invitaciones\":[]}"), 401, "no-autenticado");
    }

    // --- De 18 a 21 años ------------------------------------------------------------------------------------

    @Test
    void el_dia_que_cumple_18_puede_ser_titular_sus_tutores_siguen_igual_y_luego_decide_ella() throws Exception {
        ZoneId madrid = ZoneId.of("Europe/Madrid");
        LocalDate hoy = LocalDate.now(madrid);
        Familia f = alta("clan", hoy.minusYears(18).plusDays(1), 1);
        Nueva madre = cuentaNueva();
        Nueva ella = cuentaNueva();
        assertThat(aceptar(madre.token(), invitar(f.tutores().get(0), madre.correo())).statusCode()).isEqualTo(200);
        UUID invitacionDeElla = invitar(f.educando(), ella.correo());
        UUID cuentaMadre = cuentaDe(madre.sujeto());

        // La víspera aún no puede, y no se publica la mayoría de edad.
        problema(aceptar(ella.token(), invitacionDeElla), 409, "aun-no-es-mayor-de-edad");
        mayorias.revisar();
        assertThat(mayoriasPublicadas(f.educando())).isZero();

        // El día en que cumple 18 (hora del grupo).
        ((RelojAjustable) reloj).fijar(hoy.plusDays(1).atTime(0, 5).atZone(madrid).toInstant());
        assertThat(mayorias.revisar()).isGreaterThanOrEqualTo(1);
        assertThat(mayorias.revisar()).isZero();
        assertThat(mayoriasPublicadas(f.educando())).isEqualTo(1);
        // Sus tutores siguen pudiendo lo mismo que el día anterior.
        assertThat(permisos.puede(cuentaMadre, Relaciones.PUEDE_FIRMAR, Objeto.educando(f.educando()))).isTrue();
        HttpResponse<String> ok = aceptar(ella.token(), invitacionDeElla);
        assertThat(ok.statusCode()).as(ok.body()).isEqualTo(200);
        assertThat(leer(ok).path("tipo").asString()).isEqualTo("titular");
        assertThat(permisos.puede(cuentaMadre, Relaciones.PUEDE_FIRMAR, Objeto.educando(f.educando()))).isTrue();

        // «Mi ficha» y quién puede actuar por ella.
        String sElla = ella.nuevaSesion();
        fijar(sElla, BREZO);
        JsonNode mia = leer(app("GET", "/v1/familia/yo/ficha", sElla, null));
        assertThat(mia.path("id").asString()).isEqualTo(f.educando().toString());
        assertThat(mia.path("autorizaciones").get(0).path("derechos").toString()).isEqualTo(TODOS);
        assertThat(mia.path("autorizaciones").get(0).has("confirmadaEn")).isFalse();
        JsonNode deLaMadre = leer(app("GET", "/v1/familia/hijos/" + f.educando(), madreSesion(madre), null));
        assertThat(deLaMadre.path("mayorDeEdad").asBoolean()).isTrue();
        assertThat(deLaMadre.path("gestionaTitular").asBoolean()).isTrue();

        // Retira «firmar» a su madre: el siguiente intento de ella se rechaza y la coordinación no puede devolvérselo.
        HttpResponse<String> retira = app("PUT", "/v1/familia/yo/autorizaciones/" + f.tutores().get(0), sElla,
                "{\"derechos\":[\"ver\",\"documentar\",\"pagar\",\"avisos\",\"recoger\"]}");
        assertThat(retira.statusCode()).as(retira.body()).isEqualTo(200);
        assertThat(leer(retira).path("autorizaciones").get(0).has("confirmadaEn")).isTrue();
        assertThat(permisos.puede(cuentaMadre, Relaciones.PUEDE_FIRMAR, Objeto.educando(f.educando()))).isFalse();
        assertThat(permisos.puede(cuentaMadre, Relaciones.PUEDE_VER, Objeto.educando(f.educando()))).isTrue();
        problema(derechos(sesion("marta", BREZO, true), f.educando(), f.tutores().get(0), TODOS, "Petición de la madre"),
                409, "derechos-los-decide-el-titular");
        JsonNode kraal = leer(get("/v1/kraal/educandos/" + f.educando(), sesion("pablo", BREZO, true)));
        assertThat(kraal.path("titular").path("estadoApp").asString()).isEqualTo("activa");
        assertThat(kraal.path("titular").path("confirmado").asBoolean()).isTrue();
        assertThat(kraal.path("tutores").get(0).path("decideTitular").asBoolean()).isTrue();

        // Solo el titular cambia sus autorizaciones: su madre no es titular de nada.
        problema(app("PUT", "/v1/familia/yo/autorizaciones/" + f.tutores().get(0), madreSesion(madre), "{\"derechos\":[]}"),
                404, "no-es-titular");
        problema(app("PUT", "/v1/familia/yo/autorizaciones/" + UUID.randomUUID(), sElla, "{\"derechos\":[]}"), 404, "no-encontrado");
        problema(app("GET", "/v1/familia/yo/ficha", madreSesion(madre), null), 404, "no-es-titular");
    }

    @Test
    void con_edad_de_ronda_18_pero_17_anos_reales_aun_no_puede_ser_titular() throws Exception {
        // Nacido en diciembre de 2008: en septiembre de 2026 su edad de ronda es 18, pero tiene 17.
        ((RelojAjustable) reloj).fijar(LocalDate.of(2026, 9, 15).atTime(12, 0).atZone(ZoneId.of("Europe/Madrid")).toInstant());
        Familia f = alta("clan", LocalDate.of(2008, 12, 20), 1);
        Nueva el = cuentaNueva();
        problema(aceptar(el.token(), invitar(f.educando(), el.correo())), 409, "aun-no-es-mayor-de-edad");
        assertThat(leer(get("/v1/kraal/educandos/" + f.educando(), sesion("pablo", BREZO, true))).path("mayorDeEdad").asBoolean())
                .isFalse();
    }

    @Test
    void una_persona_de_19_anos_sin_cuenta_se_gestiona_desde_la_app_de_su_familia() throws Exception {
        Familia f = alta("clan", LocalDate.now(ZoneId.of("Europe/Madrid")).minusYears(19), 1);
        Nueva madre = cuentaNueva();
        assertThat(aceptar(madre.token(), invitar(f.tutores().get(0), madre.correo())).statusCode()).isEqualTo(200);
        JsonNode ficha = leer(app("GET", "/v1/familia/hijos/" + f.educando(), madreSesion(madre), null));
        assertThat(ficha.path("mayorDeEdad").asBoolean()).isTrue();
        assertThat(ficha.path("gestionaTitular").asBoolean()).isFalse();
        assertThat(ficha.path("misDerechos").toString()).isEqualTo(TODOS);
        // Y la coordinación sigue fijando los derechos mientras no sea titular.
        assertThat(derechos(sesion("marta", BREZO, true), f.educando(), f.tutores().get(0), TODOS, "Revisión").statusCode()).isEqualTo(200);
    }

    @Test
    void sofia_titular_de_la_semilla_ve_su_ficha_y_quien_actua_por_ella() throws Exception {
        JsonNode mia = leer(app("GET", "/v1/familia/yo/ficha", sesion("sofia", BREZO, false), null));
        assertThat(mia.path("nombre").asString()).isEqualTo("Sofía");
        assertThat(nombres(mia.path("autorizaciones"), "nombre")).containsExactly("Pilar");
        problema(app("GET", "/v1/familia/yo/ficha", sesion("ana", BREZO, false), null), 404, "no-es-titular");
    }

    // --- Censo del kraal -------------------------------------------------------------------------------------

    @Test
    void cada_persona_del_kraal_ve_solo_sus_secciones_y_la_secretaria_todo() throws Exception {
        JsonNode todo = leer(get("/v1/kraal/educandos", sesion("pablo", BREZO, true))).path("educandos");
        assertThat(nombres(todo, "nombre")).contains("Lucía", "Mario", "Sofía", "Daniel", "Hugo").doesNotContain("Noa", "Aday");
        JsonNode tropa = leer(get("/v1/kraal/educandos", sesion("irene", BREZO, true))).path("educandos");
        assertThat(nombres(tropa, "nombre")).contains("Lucía").doesNotContain("Mario", "Sofía", "Hugo");
        tropa.forEach(e -> assertThat(e.path("seccion").path("tipo").asString()).isEqualTo("tropa"));
        assertThat(leer(get("/v1/kraal/educandos", sesion("raul", BREZO, true))).path("educandos").size()).isEqualTo(tropa.size());
        // La coordinación de tropa no abre la ficha de un educando de manada (ni de otro grupo).
        problema(get("/v1/kraal/educandos/" + DatosSemilla.persona("brezo", "mario"), sesion("irene", BREZO, true)), 404, "no-encontrado");
        assertThat(get("/v1/kraal/educandos/" + DatosSemilla.persona("brezo", "lucia"), sesion("irene", BREZO, true)).statusCode())
                .isEqualTo(200);
        problema(get("/v1/kraal/educandos/" + DatosSemilla.persona("drago", "noa"), sesion("marta", BREZO, true)), 404, "no-encontrado");
        // Una sección que no ve, o de otro grupo, da una lista vacía.
        assertThat(leer(get("/v1/kraal/educandos?seccion=" + DatosSemilla.seccion("brezo", "manada"), sesion("irene", BREZO, true)))
                .path("educandos").size()).isZero();
        assertThat(leer(get("/v1/kraal/educandos?seccion=" + DatosSemilla.seccion("drago", "manada"), sesion("pablo", BREZO, true)))
                .path("educandos").size()).isZero();
        // Búsqueda y mayores de edad, con el estado de su app y si ha confirmado quién actúa por ella.
        assertThat(nombres(leer(get("/v1/kraal/educandos?q=LUC", sesion("pablo", BREZO, true))).path("educandos"), "nombre"))
                .containsExactly("Lucía");
        JsonNode mayores = leer(get("/v1/kraal/educandos?mayores=true", sesion("pablo", BREZO, true))).path("educandos");
        assertThat(nombres(mayores, "nombre")).contains("Sofía").doesNotContain("Daniel", "Lucía");
        JsonNode sofia = mayores.get(nombres(mayores, "nombre").indexOf("Sofía"));
        assertThat(sofia.path("titular").path("estadoApp").asString()).isEqualTo("activa");
        assertThat(sofia.path("tutores").get(0).path("estadoApp").asString()).isEqualTo("invitacion-enviada");
        // Sin segundo paso o sin sesión, nada; una familia tampoco.
        problema(get("/v1/kraal/educandos", sesion("ana", BREZO, false)), 403, "segundo-paso-requerido");
        problema(get("/v1/kraal/educandos", null), 401, "no-autenticado");
        problema(get("/v1/kraal/educandos", sesion("ana", BREZO, true)), 403, "sin-permiso");
    }

    @Test
    void el_alta_manual_es_de_la_secretaria_o_la_coordinacion_e_idempotente() throws Exception {
        String cuerpo = "{\"id\":\"" + Ids.nuevo() + "\",\"nombre\":\"Leo\",\"apellidos\":\"Prueba Inventada\",\"fechaNacimiento\":\"2019-02-02\","
                + "\"seccionId\":\"" + DatosSemilla.seccion("brezo", "castores") + "\",\"tutores\":[]}";
        problema(enviar("POST", "/v1/kraal/educandos", sesion("irene", BREZO, true), cuerpo), 403, "sin-permiso");
        problema(enviar("POST", "/v1/kraal/educandos", sesion("tomas", DRAGO, true), cuerpo.replace(
                DatosSemilla.seccion("brezo", "castores").toString(), DatosSemilla.seccion("brezo", "castores").toString())), 404, "no-encontrado");
        HttpResponse<String> a = enviar("POST", "/v1/kraal/educandos", sesion("marta", BREZO, true), cuerpo);
        HttpResponse<String> b = enviar("POST", "/v1/kraal/educandos", sesion("marta", BREZO, true), cuerpo);
        assertThat(a.statusCode()).as(a.body()).isEqualTo(200);
        assertThat(leer(b).path("id")).isEqualTo(leer(a).path("id"));
        assertThat(leer(a).path("seccion").path("tipo").asString()).isEqualTo("castores");
        problema(enviar("POST", "/v1/kraal/educandos", sesion("marta", BREZO, true), "{\"id\":\"" + Ids.nuevo() + "\"}"),
                400, "peticion-no-valida");
    }

    @Test
    void reintentos_simultaneos_del_alta_y_de_invitaciones_no_dan_errores_del_servidor() throws Exception {
        String pablo = sesion("pablo", BREZO, true);
        UUID id = Ids.nuevo();
        String cuerpo = "{\"id\":\"" + id + "\",\"nombre\":\"Iris\",\"apellidos\":\"Prueba Inventada\",\"fechaNacimiento\":\"2016-06-06\","
                + "\"seccionId\":\"" + DatosSemilla.seccion("brezo", "manada") + "\",\"tutores\":[{\"id\":\"" + Ids.nuevo()
                + "\",\"nombre\":\"Tutor\",\"apellidos\":\"Prueba Inventada\",\"derechos\":" + TODOS + "}]}";
        List<java.util.concurrent.CompletableFuture<HttpResponse<String>>> altas = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            altas.add(java.util.concurrent.CompletableFuture.supplyAsync(() -> {
                try {
                    return enviar("POST", "/v1/kraal/educandos", pablo, cuerpo);
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }));
        }
        for (var a : altas) {
            assertThat(a.get().statusCode()).as(a.get().body()).isEqualTo(200);
        }
        UUID tutor = UUID.fromString(leer(altas.get(0).get()).path("tutores").get(0).path("personaId").asString());
        List<java.util.concurrent.CompletableFuture<HttpResponse<String>>> invitaciones = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            String lote = "{\"invitaciones\":[{\"id\":\"" + Ids.nuevo() + "\",\"personaId\":\"" + tutor + "\",\"correo\":\"t" + i + "@example.com\"}]}";
            invitaciones.add(java.util.concurrent.CompletableFuture.supplyAsync(() -> {
                try {
                    return enviar("POST", "/v1/kraal/invitaciones", pablo, lote);
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }));
        }
        for (var a : invitaciones) {
            assertThat(a.get().statusCode()).as(a.get().body()).isEqualTo(200);
        }
        JsonNode ficha = leer(get("/v1/kraal/educandos/" + id, pablo));
        assertThat(nombres(ficha.path("invitaciones"), "estado")).containsOnly("enviada", "anulada")
                .filteredOn("enviada"::equals).hasSize(1);
    }

    // --- Ayudas de esta prueba -------------------------------------------------------------------------------

    String madreSesion(Nueva madre) throws Exception {
        String s = madre.nuevaSesion();
        fijar(s, BREZO);
        return s;
    }

    int mayoriasPublicadas(UUID persona) throws Exception {
        return Integer.parseInt(outbox("select count(*) from grupo.outbox where tipo = 'grupo.mayoria-de-edad-alcanzada.v1' "
                + "and sobre::text like '%" + persona + "%'"));
    }

    /** Consulta de un solo valor sobre el outbox de grupo, con el grupo de Brezo fijado (el RLS es forzado). */
    String outbox(String sql) throws Exception {
        try (Connection c = DriverManager.getConnection(BaseDeDatosDePrueba.url(), "grupo_dueno", "grupo_dueno");
             Statement s = c.createStatement()) {
            s.execute("select set_config('app.tenant_id', '" + BREZO + "', false)");
            try (ResultSet rs = s.executeQuery(sql)) {
                rs.next();
                return rs.getString(1);
            }
        }
    }
}
