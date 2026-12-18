package app.mikraal.plataforma;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.plataforma.auditoria.Auditoria;
import app.mikraal.plataforma.cifrado.AlmacenDeClavesLocal;
import app.mikraal.plataforma.cifrado.CifradoDeCampos;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.id.Ids;
import app.mikraal.plataforma.outbox.ConsumidorDeEventos;
import app.mikraal.plataforma.outbox.Evento;
import app.mikraal.plataforma.outbox.EventoRecibido;
import app.mikraal.plataforma.outbox.Repartidor;
import app.mikraal.plataforma.pruebas.BaseDeDatosDePrueba;
import app.mikraal.plataforma.pruebas.ComprobadorDeFugas;
import app.mikraal.plataforma.pruebas.RevisorDeMigraciones;
import app.mikraal.plataforma.pruebas.TablasSinGrupo;
import java.sql.Connection;
import java.sql.Statement;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Revisor de migraciones y test de fuga sobre las tablas de plataforma y las comunes de los módulos, más las
 * pruebas de que ambos detectan lo que deben (se rompe una base de datos a propósito).
 */
class AislamientoEntreGruposTest {

    static final List<String> ESQUEMAS = List.of("plataforma", "grupo", "acceso");
    static final UUID BREZO = Ids.nuevo();
    static final UUID DRAGO = Ids.nuevo();

    /** Base de datos nueva con datos en todas las tablas con grupo, para los dos grupos. */
    private static EntornoPlataforma conDatos() {
        EntornoPlataforma e = new EntornoPlataforma(BaseDeDatosDePrueba.nuevaBaseDeDatos(), 2);
        var cifrado = new CifradoDeCampos(e.plataforma, new AlmacenDeClavesLocal(Base64.getEncoder().encodeToString(new byte[32])), e.reloj);
        var auditoria = new Auditoria(e.plataforma, e.reloj);
        ConsumidorDeEventos consumidor = new ConsumidorDeEventos() {
            public String nombre() {
                return "acceso.prueba";
            }

            public Set<String> tipos() {
                return Set.of("grupo.prueba-hecha.v1");
            }

            public app.mikraal.plataforma.bd.ModuloBd modulo() {
                return e.acceso;
            }

            public void procesar(EventoRecibido evento) {
            }
        };
        // Un consumidor en grupo para que su tabla de procesados también tenga datos.
        ConsumidorDeEventos enGrupo = new ConsumidorDeEventos() {
            public String nombre() {
                return "grupo.prueba";
            }

            public Set<String> tipos() {
                return Set.of("grupo.prueba-hecha.v1");
            }

            public app.mikraal.plataforma.bd.ModuloBd modulo() {
                return e.grupo;
            }

            public void procesar(EventoRecibido evento) {
            }
        };
        for (UUID g : List.of(BREZO, DRAGO)) {
            ContextoActual.con(Contexto.deCuenta(Ids.nuevo(), g), () -> {
                e.grupo.tx().enGrupo(() -> e.outboxGrupo.publicar(Evento.nuevo("grupo.prueba-hecha.v1", Map.of("cosaId", g.toString()))));
                // Uno se queda sin entregar en el outbox de acceso no existe: acceso no publica en estas pruebas,
                // así que su outbox recibe una fila directamente.
                e.acceso.tx().enGrupo(() -> e.acceso.jdbc().sql(
                        "insert into outbox (id, tenant_id, tipo, schema_version, sobre, creado_en, proximo_intento) "
                        + "values (?, ?, 'acceso.prueba.v1', 1, '{}'::jsonb, now(), now())").params(Ids.nuevo(), g).update());
                cifrado.cifrar(Ids.nuevo(), "x", new CifradoDeCampos.Ubicacion("t", "c", Ids.nuevo()));
                auditoria.registrar("prueba", "consultar", Ids.nuevo(), null);
            });
        }
        new Repartidor(List.of(e.outboxGrupo), List.of(consumidor, enGrupo), () -> List.of(BREZO, DRAGO), e.errores, e.json, e.reloj, 3)
                .repartir();
        return e;
    }

    @Test
    void las_migraciones_de_plataforma_y_comunes_pasan_el_revisor() throws Exception {
        try (EntornoPlataforma e = new EntornoPlataforma(BaseDeDatosDePrueba.nuevaBaseDeDatos(), 1);
             Connection c = BaseDeDatosDePrueba.superusuario(e.url)) {
            assertThat(RevisorDeMigraciones.revisar(c, ESQUEMAS, TablasSinGrupo.leer())).isEmpty();
        }
    }

    @Test
    void el_revisor_rechaza_una_tabla_sin_tenant_sin_rls_o_sin_politicas_y_vistas_o_funciones_inseguras() throws Exception {
        try (EntornoPlataforma e = new EntornoPlataforma(BaseDeDatosDePrueba.nuevaBaseDeDatos(), 1);
             Connection c = BaseDeDatosDePrueba.superusuario(e.url); Statement s = c.createStatement()) {
            s.execute("set role grupo_dueno");
            s.execute("create table grupo.sin_tenant (id uuid primary key)");
            s.execute("create table grupo.tenant_nulo (id uuid primary key, tenant_id uuid)");
            s.execute("create table grupo.sin_rls (id uuid primary key, tenant_id uuid not null)");
            s.execute("create table grupo.sin_forzar (id uuid primary key, tenant_id uuid not null)");
            s.execute("alter table grupo.sin_forzar enable row level security");
            s.execute("create policy p on grupo.sin_forzar using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) "
                      + "with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)");
            s.execute("create table grupo.sin_check (id uuid primary key, tenant_id uuid not null)");
            s.execute("alter table grupo.sin_check enable row level security");
            s.execute("alter table grupo.sin_check force row level security");
            s.execute("create policy p on grupo.sin_check for select using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)");
            s.execute("create table grupo.permisiva (id uuid primary key, tenant_id uuid not null)");
            s.execute("alter table grupo.permisiva enable row level security");
            s.execute("alter table grupo.permisiva force row level security");
            s.execute("create policy p on grupo.permisiva using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) "
                      + "with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)");
            s.execute("create policy abierta on grupo.permisiva using (true)");
            s.execute("create view grupo.vista as select id from grupo.sin_rls");
            s.execute("create function grupo.peligrosa() returns int language sql security definer as 'select 1'");

            List<String> fallos = RevisorDeMigraciones.revisar(c, List.of("grupo"), TablasSinGrupo.leer())
                    .stream().map(Object::toString).toList();

            assertThat(fallos).contains(
                    "grupo.sin_tenant: sin columna tenant_id uuid not null",
                    "grupo.tenant_nulo: sin columna tenant_id uuid not null",
                    "grupo.sin_rls: RLS no activado",
                    "grupo.sin_rls: RLS no forzado",
                    "grupo.sin_forzar: RLS no forzado",
                    "grupo.sin_check: sin política con USING y WITH CHECK sobre app.tenant_id",
                    "grupo.permisiva: política permisiva abierta que no filtra por app.tenant_id",
                    "grupo.vista: vista sin security_invoker",
                    "grupo.peligrosa: función SECURITY DEFINER");
            assertThat(fallos).noneMatch(f -> f.startsWith("grupo.outbox") || f.startsWith("grupo.eventos_procesados"));
        }
    }

    @Test
    void ningun_grupo_ve_ni_toca_las_filas_de_otro() throws Exception {
        try (EntornoPlataforma e = conDatos()) {
            assertThat(ComprobadorDeFugas.comprobar(e.url, e.propiedades, ESQUEMAS, TablasSinGrupo.leer(), BREZO, DRAGO)).isEmpty();
            assertThat(ComprobadorDeFugas.comprobar(e.url, e.propiedades, ESQUEMAS, TablasSinGrupo.leer(), DRAGO, BREZO)).isEmpty();
        }
    }

    @Test
    void al_quitar_a_proposito_una_politica_rls_el_test_de_fuga_falla() throws Exception {
        try (EntornoPlataforma e = conDatos(); Connection c = BaseDeDatosDePrueba.superusuario(e.url);
             Statement s = c.createStatement()) {
            s.execute("set role grupo_dueno");
            s.execute("drop policy aislamiento_grupo on grupo.outbox");
            s.execute("create policy abierta on grupo.outbox using (true) with check (true)");

            List<String> fallos = ComprobadorDeFugas.comprobar(e.url, e.propiedades, ESQUEMAS, TablasSinGrupo.leer(), BREZO, DRAGO);
            assertThat(fallos).anyMatch(f -> f.startsWith("grupo.outbox: sin grupo se ven"))
                    .anyMatch(f -> f.startsWith("grupo.outbox: el grupo B ve"))
                    .anyMatch(f -> f.startsWith("grupo.outbox: el grupo A mueve"));
        }
    }

    @Test
    void al_desactivar_rls_en_una_tabla_el_test_de_fuga_falla() throws Exception {
        try (EntornoPlataforma e = conDatos(); Connection c = BaseDeDatosDePrueba.superusuario(e.url);
             Statement s = c.createStatement()) {
            s.execute("set role plataforma_dueno");
            s.execute("alter table plataforma.claves_datos disable row level security");

            List<String> fallos = ComprobadorDeFugas.comprobar(e.url, e.propiedades, ESQUEMAS, TablasSinGrupo.leer(), BREZO, DRAGO);
            assertThat(fallos).anyMatch(f -> f.startsWith("plataforma.claves_datos: el grupo B ve"));
        }
    }

    @Test
    void al_quitar_la_politica_sin_sustituirla_el_test_de_fuga_falla_por_el_control_positivo() throws Exception {
        try (EntornoPlataforma e = conDatos(); Connection c = BaseDeDatosDePrueba.superusuario(e.url);
             Statement s = c.createStatement()) {
            s.execute("set role acceso_dueno");
            s.execute("drop policy aislamiento_grupo on acceso.eventos_procesados");

            List<String> fallos = ComprobadorDeFugas.comprobar(e.url, e.propiedades, ESQUEMAS, TablasSinGrupo.leer(), BREZO, DRAGO);
            assertThat(fallos).anyMatch(f -> f.startsWith("acceso.eventos_procesados: el grupo A no ve ninguna fila suya"));
        }
    }
}
