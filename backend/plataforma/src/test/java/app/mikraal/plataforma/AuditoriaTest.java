package app.mikraal.plataforma;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.plataforma.auditoria.Auditoria;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.id.Ids;
import app.mikraal.plataforma.pruebas.BaseDeDatosDePrueba;
import java.sql.Connection;
import java.sql.Statement;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.dao.PermissionDeniedDataAccessException;

class AuditoriaTest {

    static EntornoPlataforma entorno;
    static Auditoria auditoria;
    static final UUID BREZO = Ids.nuevo();

    @BeforeAll
    static void preparar() {
        entorno = new EntornoPlataforma(BaseDeDatosDePrueba.nuevaBaseDeDatos(), 2);
        auditoria = new Auditoria(entorno.plataforma, entorno.reloj);
    }

    @AfterAll
    static void cerrar() {
        entorno.close();
    }

    @Test
    void registra_quien_en_nombre_de_que_que_dato_sobre_quien_cuando_y_por_que() {
        UUID cuenta = Ids.nuevo();
        UUID persona = Ids.nuevo();
        Contexto ctx = Contexto.deCuenta(cuenta, BREZO).enNombreDe("cargo:coordinacion-seccion");
        UUID id = ContextoActual.con(ctx, () -> auditoria.registrar("salud.ficha", "consultar", persona, "acampada"));

        Map<String, Object> fila = ContextoActual.con(ctx, () -> entorno.plataforma.tx().enGrupo(() ->
                entorno.plataforma.jdbc().sql("select * from auditoria where id = ?").param(id).query().singleRow()));
        assertThat(fila).containsEntry("cuenta_id", cuenta).containsEntry("en_nombre_de", "cargo:coordinacion-seccion")
                .containsEntry("dato", "salud.ficha").containsEntry("accion", "consultar")
                .containsEntry("sujeto_id", persona).containsEntry("motivo", "acampada")
                .containsEntry("tenant_id", BREZO);
        assertThat(fila.get("cuando")).isNotNull();
    }

    @Test
    void es_de_solo_insercion_para_la_aplicacion() {
        UUID id = ContextoActual.con(Contexto.deCuenta(Ids.nuevo(), BREZO),
                () -> auditoria.registrar("salud.ficha", "consultar", Ids.nuevo(), null));
        ContextoActual.con(Contexto.sistema(BREZO), () -> {
            assertThatThrownBy(() -> entorno.plataforma.tx().enGrupo(() ->
                    entorno.plataforma.jdbc().sql("update auditoria set motivo = 'x' where id = ?").param(id).update()))
                    .isInstanceOf(PermissionDeniedDataAccessException.class).hasMessageContaining("permission denied");
            assertThatThrownBy(() -> entorno.plataforma.tx().enGrupo(() ->
                    entorno.plataforma.jdbc().sql("delete from auditoria where id = ?").param(id).update()))
                    .hasMessageContaining("permission denied");
        });
    }

    @Test
    void ni_siquiera_el_rol_dueno_puede_modificarla() throws Exception {
        ContextoActual.con(Contexto.deCuenta(Ids.nuevo(), BREZO),
                () -> auditoria.registrar("salud.ficha", "consultar", Ids.nuevo(), null));
        try (Connection c = java.sql.DriverManager.getConnection(entorno.url, "plataforma_dueno", "plataforma_dueno");
             Statement s = c.createStatement()) {
            s.execute("select set_config('app.tenant_id', '" + BREZO + "', false)");
            assertThatThrownBy(() -> s.executeUpdate("update plataforma.auditoria set motivo = 'x'"))
                    .hasMessageContaining("solo inserción");
            assertThatThrownBy(() -> s.executeUpdate("delete from plataforma.auditoria"))
                    .hasMessageContaining("solo inserción");
        }
    }
}
