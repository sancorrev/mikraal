package app.mikraal.plataforma;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.plataforma.bd.GestorTransacciones;
import app.mikraal.plataforma.bd.Transacciones;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.contexto.SinGrupoActivo;
import app.mikraal.plataforma.id.Ids;
import app.mikraal.plataforma.outbox.Evento;
import app.mikraal.plataforma.pruebas.BaseDeDatosDePrueba;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.datasource.AbstractDataSource;

class TransaccionesConGrupoTest {

    static EntornoPlataforma entorno;
    static final UUID BREZO = Ids.nuevo();
    static final UUID DRAGO = Ids.nuevo();

    @BeforeAll
    static void preparar() {
        // Pool reducido a una conexión: todas las transacciones reutilizan la misma.
        entorno = new EntornoPlataforma(BaseDeDatosDePrueba.nuevaBaseDeDatos(), 1);
        for (UUID g : List.of(BREZO, DRAGO)) {
            ContextoActual.con(Contexto.sistema(g), () -> entorno.grupo.tx().enGrupo(
                    () -> entorno.outboxGrupo.publicar(Evento.nuevo("grupo.prueba-hecha.v1", Map.of("cosaId", g.toString())))));
        }
    }

    @AfterAll
    static void cerrar() {
        entorno.close();
    }

    @Test
    void una_transaccion_de_negocio_sin_grupo_se_rechaza_antes_de_pedir_conexion() {
        AtomicInteger pedidas = new AtomicInteger();
        var ds = new AbstractDataSource() {
            @Override
            public java.sql.Connection getConnection() {
                pedidas.incrementAndGet();
                throw new AssertionError("No debería pedir conexión");
            }

            @Override
            public java.sql.Connection getConnection(String u, String p) {
                return getConnection();
            }
        };
        Transacciones tx = new Transacciones(new GestorTransacciones("prueba", ds));
        assertThatThrownBy(() -> tx.enGrupo(() -> 1)).isInstanceOf(SinGrupoActivo.class);
        // También con cuenta pero sin grupo.
        assertThatThrownBy(() -> ContextoActual.con(Contexto.deCuenta(Ids.nuevo(), null), () -> tx.enGrupo(() -> 1)))
                .isInstanceOf(SinGrupoActivo.class);
        assertThat(pedidas).hasValue(0);
    }

    @Test
    void sin_grupo_fijado_no_se_ve_ninguna_fila() {
        long filas = entorno.grupo.tx().sinGrupo(() ->
                entorno.grupo.jdbc().sql("select count(*) from outbox").query(Long.class).single());
        assertThat(filas).isZero();
        // Fuera de transacción tampoco: la conexión no lleva grupo.
        long sinTx = entorno.grupo.jdbc().sql("select count(*) from outbox").query(Long.class).single();
        assertThat(sinTx).isZero();
    }

    @Test
    void con_una_sola_conexion_dos_peticiones_seguidas_de_grupos_distintos_no_se_mezclan() {
        for (int i = 0; i < 5; i++) {
            for (UUID g : List.of(BREZO, DRAGO, BREZO)) {
                List<UUID> vistos = ContextoActual.con(Contexto.sistema(g), () -> entorno.grupo.tx().enGrupo(() ->
                        entorno.grupo.jdbc().sql("select tenant_id from outbox").query(UUID.class).list()));
                assertThat(vistos).containsOnly(g).hasSize(1);
                String ajuste = ContextoActual.con(Contexto.sistema(g), () -> entorno.grupo.tx().enGrupo(() ->
                        entorno.grupo.jdbc().sql("select current_setting('app.tenant_id', true)").query(String.class).single()));
                assertThat(ajuste).isEqualTo(g.toString());
            }
            // Y una transacción sin grupo justo después no hereda el anterior.
            String despues = entorno.grupo.tx().sinGrupo(() ->
                    entorno.grupo.jdbc().sql("select coalesce(current_setting('app.tenant_id', true), '')").query(String.class).single());
            assertThat(despues).isEmpty();
        }
    }

    @Test
    void la_cuenta_del_contexto_se_fija_en_la_transaccion() {
        UUID cuenta = Ids.nuevo();
        String visto = ContextoActual.con(Contexto.deCuenta(cuenta, BREZO), () -> entorno.grupo.tx().enGrupo(() ->
                entorno.grupo.jdbc().sql("select current_setting('app.cuenta_id', true)").query(String.class).single()));
        assertThat(visto).isEqualTo(cuenta.toString());
    }

    @Test
    void dentro_de_una_transaccion_sin_grupo_una_nueva_vuelve_a_exigir_grupo() {
        assertThatThrownBy(() -> entorno.grupo.tx().sinGrupo(() -> entorno.acceso.tx().enGrupo(() -> 1)))
                .isInstanceOf(SinGrupoActivo.class);
    }
}
