package app.mikraal.app;

import static app.mikraal.acceso.api.Relaciones.PUEDE_FIRMAR;
import static app.mikraal.acceso.api.Relaciones.PUEDE_VER;
import static app.mikraal.acceso.api.Relaciones.VER_SALUD;
import static app.mikraal.app.pruebas.DatosSemilla.cuentaId;
import static app.mikraal.app.pruebas.DatosSemilla.grupo;
import static app.mikraal.app.pruebas.DatosSemilla.persona;
import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.acceso.api.Objeto;
import app.mikraal.acceso.api.Permisos;
import app.mikraal.app.pruebas.DatosSemilla;
import app.mikraal.app.pruebas.PruebaDeIntegracion;
import app.mikraal.plataforma.auditoria.Auditoria;
import app.mikraal.plataforma.bd.PropiedadesBd;
import app.mikraal.plataforma.cifrado.CifradoDeCampos;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.id.Ids;
import app.mikraal.plataforma.outbox.Evento;
import app.mikraal.plataforma.outbox.Outbox;
import app.mikraal.plataforma.outbox.Repartidor;
import app.mikraal.plataforma.pruebas.BaseDeDatosDePrueba;
import app.mikraal.plataforma.pruebas.ComprobadorDeFugas;
import app.mikraal.plataforma.pruebas.RevisorDeMigraciones;
import app.mikraal.plataforma.pruebas.TablasSinGrupo;
import app.mikraal.plataforma.semilla.Sembrador;
import app.mikraal.plataforma.semilla.Semilla;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;

@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AislamientoYSemillaTest extends PruebaDeIntegracion {

    static final List<String> ESQUEMAS = List.of("plataforma", "acceso", "grupo", "tesoreria", "actividades");

    @Autowired
    List<Outbox> outboxes;
    @Autowired
    Repartidor repartidor;
    @Autowired
    CifradoDeCampos cifrado;
    @Autowired
    Auditoria auditoria;
    @Autowired
    Permisos permisos;
    @Autowired
    List<Sembrador> sembradores;

    /** Datos en todas las tablas con grupo de los dos grupos, también las que la semilla no llena. */
    @BeforeAll
    void datosEnTodasLasTablas() {
        for (String g : List.of("brezo", "drago")) {
            ContextoActual.con(Contexto.deCuenta(cuentaId("marta"), grupo(g)).enNombreDe("cargo:prueba"), () -> {
                for (Outbox o : outboxes) {
                    o.modulo().tx().enGrupo(() -> o.publicar(
                            Evento.nuevo(o.modulo().nombre() + ".prueba-hecha.v1", Map.of("cosaId", Ids.nuevo().toString()))));
                }
                cifrado.cifrar(Ids.nuevo(), "dato", new CifradoDeCampos.Ubicacion("prueba", "c", Ids.nuevo()));
                auditoria.registrar("prueba", "consultar", Ids.nuevo(), null);
            });
        }
        repartidor.repartir();
    }

    @Test
    void todas_las_migraciones_pasan_el_revisor() throws Exception {
        try (Connection c = BaseDeDatosDePrueba.superusuario(BaseDeDatosDePrueba.url())) {
            assertThat(RevisorDeMigraciones.revisar(c, ESQUEMAS, TablasSinGrupo.leer())).isEmpty();
        }
    }

    @Test
    void ningun_grupo_ve_ni_toca_las_filas_del_otro_en_ninguna_tabla() throws Exception {
        PropiedadesBd p = BaseDeDatosDePrueba.propiedades();
        List<TablasSinGrupo.Entrada> lista = TablasSinGrupo.leer();
        assertThat(ComprobadorDeFugas.comprobar(p.url(), p, ESQUEMAS, lista, grupo("brezo"), grupo("drago"))).isEmpty();
        assertThat(ComprobadorDeFugas.comprobar(p.url(), p, ESQUEMAS, lista, grupo("drago"), grupo("brezo"))).isEmpty();
    }

    @Test
    void los_vinculos_cuenta_persona_solo_los_ve_su_cuenta_o_su_grupo() throws Exception {
        try (Connection c = DriverManager.getConnection(BaseDeDatosDePrueba.url(), "acceso_app", "acceso_app")) {
            c.setAutoCommit(false);
            // Carmen ve sus dos vínculos (Brezo y Drago) sin grupo fijado; nada de nadie más.
            assertThat(personasVisibles(c, cuentaId("carmen"), null))
                    .containsExactlyInAnyOrder(persona("brezo", "carmen"), persona("drago", "carmen"));
            // Sin cuenta ni grupo, nada.
            assertThat(personasVisibles(c, null, null)).isEmpty();
            // Con grupo Drago y sin cuenta: solo vínculos de Drago.
            assertThat(personasVisibles(c, null, grupo("drago")))
                    .containsExactlyInAnyOrder(persona("drago", "carmen"), persona("drago", "tomas"), persona("drago", "ivan"),
                            persona("drago", "aday"));
            // Ana no ve los de Carmen.
            assertThat(personasVisibles(c, cuentaId("ana"), null)).containsExactly(persona("brezo", "ana"));
        }
    }

    @Test
    void las_sesiones_solo_las_ve_su_cuenta() throws Exception {
        String sid = sid();
        get("/v1/pruebas/contexto", app.mikraal.app.pruebas.Tokens.de(DatosSemilla.sujeto("ana"), sid));
        try (Connection c = DriverManager.getConnection(BaseDeDatosDePrueba.url(), "acceso_app", "acceso_app")) {
            c.setAutoCommit(false);
            assertThat(contar(c, cuentaId("ana"), null, "select count(*) from acceso.sesion where sid = '" + sid + "'")).isEqualTo(1);
            assertThat(contar(c, cuentaId("javier"), null, "select count(*) from acceso.sesion where sid = '" + sid + "'")).isZero();
            assertThat(contar(c, null, grupo("brezo"), "select count(*) from acceso.sesion")).isZero();
        }
    }

    @Test
    void los_permisos_sembrados_siguen_el_modelo() {
        UUID lucia = persona("brezo", "lucia");
        assertThat(permisos.puede(cuentaId("ana"), VER_SALUD, Objeto.educando(lucia))).isTrue();
        assertThat(permisos.puede(cuentaId("javier"), PUEDE_FIRMAR, Objeto.educando(lucia))).isTrue();
        assertThat(permisos.puede(cuentaId("irene"), VER_SALUD, Objeto.educando(lucia))).isTrue();
        assertThat(permisos.puede(cuentaId("marta"), VER_SALUD, Objeto.educando(lucia))).isTrue();
        // La secretaría no ve datos de salud; un scouter de la sección, tampoco.
        assertThat(permisos.puede(cuentaId("pablo"), VER_SALUD, Objeto.educando(lucia))).isFalse();
        assertThat(permisos.puede(cuentaId("raul"), VER_SALUD, Objeto.educando(lucia))).isFalse();
        // Sofía (18) es titular de su ficha; Daniel (17) no tiene cuenta.
        UUID sofia = persona("brezo", "sofia");
        assertThat(permisos.puede(cuentaId("sofia"), VER_SALUD, Objeto.educando(sofia))).isTrue();
        assertThat(permisos.puede(cuentaId("sofia"), PUEDE_VER, Objeto.educando(lucia))).isFalse();
        // Entre grupos, nada: Carmen es scouter en Drago y familia en Brezo.
        assertThat(permisos.puede(cuentaId("tomas"), VER_SALUD, Objeto.educando(lucia))).isFalse();
        assertThat(permisos.puede(cuentaId("carmen"), VER_SALUD, Objeto.educando(persona("brezo", "hugo")))).isTrue();
        assertThat(permisos.puede(cuentaId("carmen"), VER_SALUD, Objeto.educando(persona("drago", "noa")))).isFalse();
        assertThat(permisos.objetosCon(cuentaId("marta"), VER_SALUD, "educando"))
                .containsExactlyInAnyOrder(lucia, persona("brezo", "mario"), sofia, persona("brezo", "daniel"), persona("brezo", "hugo"));
    }

    @Test
    void la_semilla_es_idempotente() throws Exception {
        Map<String, Long> antes = recuento();
        Semilla s = Semilla.desdeClasspath();
        sembradores.stream().sorted(java.util.Comparator.comparingInt(Sembrador::orden)).forEach(x -> x.sembrar(s));
        assertThat(recuento()).isEqualTo(antes);
        assertThat(antes.get("grupo.grupo")).isEqualTo(2);
        assertThat(antes.get("grupo.seccion")).isEqualTo(12);
        // Están todas las cuentas de la semilla (otras pruebas crean más en la misma base).
        try (Connection c = BaseDeDatosDePrueba.superusuario(BaseDeDatosDePrueba.url()); Statement st = c.createStatement()) {
            String ids = DatosSemilla.SEMILLA.lista("cuentas").stream().map(n -> "'" + n.id("id") + "'")
                    .collect(java.util.stream.Collectors.joining(","));
            try (ResultSet rs = st.executeQuery("select count(*) from acceso.cuenta c join acceso.cuenta_datos d on d.cuenta_id = c.id where c.id in (" + ids + ")")) {
                rs.next();
                assertThat(rs.getInt(1)).isEqualTo(DatosSemilla.SEMILLA.lista("cuentas").size());
            }
        }
    }

    private Map<String, Long> recuento() throws Exception {
        Map<String, Long> r = new LinkedHashMap<>();
        try (Connection c = BaseDeDatosDePrueba.superusuario(BaseDeDatosDePrueba.url()); Statement s = c.createStatement()) {
            for (String t : List.of("grupo.grupo", "grupo.seccion", "grupo.ronda", "grupo.persona", "grupo.pertenencia",
                    "grupo.tutela", "grupo.cargo", "acceso.cuenta", "acceso.cuenta_datos", "acceso.cuenta_persona")) {
                try (ResultSet rs = s.executeQuery("select count(*) from " + t)) {
                    rs.next();
                    r.put(t, rs.getLong(1));
                }
            }
        }
        return r;
    }

    private static List<UUID> personasVisibles(Connection c, UUID cuenta, UUID tenant) throws Exception {
        fijar(c, cuenta, tenant);
        List<UUID> r = new java.util.ArrayList<>();
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery("select persona_id from acceso.cuenta_persona")) {
            while (rs.next()) {
                r.add(rs.getObject(1, UUID.class));
            }
        }
        c.rollback();
        return r;
    }

    private static long contar(Connection c, UUID cuenta, UUID tenant, String sql) throws Exception {
        fijar(c, cuenta, tenant);
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery(sql)) {
            rs.next();
            return rs.getLong(1);
        } finally {
            c.rollback();
        }
    }

    private static void fijar(Connection c, UUID cuenta, UUID tenant) throws Exception {
        try (var ps = c.prepareStatement("select set_config('app.cuenta_id', ?, true), set_config('app.tenant_id', ?, true)")) {
            ps.setString(1, cuenta == null ? "" : cuenta.toString());
            ps.setString(2, tenant == null ? "" : tenant.toString());
            ps.execute();
        }
    }
}
