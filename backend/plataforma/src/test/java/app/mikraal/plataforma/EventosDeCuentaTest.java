package app.mikraal.plataforma;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.id.Ids;
import app.mikraal.plataforma.outbox.ConsumidorDeEventosDeCuenta;
import app.mikraal.plataforma.outbox.Evento;
import app.mikraal.plataforma.outbox.EventoDeCuentaRecibido;
import app.mikraal.plataforma.outbox.EventoSinGrupo;
import app.mikraal.plataforma.outbox.Repartidor;
import app.mikraal.plataforma.pruebas.BaseDeDatosDePrueba;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Eventos de cuenta (paquete 02): tratan de la cuenta, única en la plataforma, y no de un grupo. Salen con la
 * misma garantía que los de grupo (misma transacción, una sola vez) y solo para tipos marcados como de cuenta.
 */
class EventosDeCuentaTest {

    static EntornoPlataforma entorno;
    static Repartidor repartidor;
    static final List<EventoDeCuentaRecibido> RECIBIDOS = new CopyOnWriteArrayList<>();
    static final ConsumidorDeEventosDeCuenta CONSUMIDOR = new ConsumidorDeEventosDeCuenta() {
        @Override
        public String nombre() {
            return "acceso.prueba-de-cuenta";
        }

        @Override
        public Set<String> tipos() {
            return Set.of("grupo.cuenta-probada.v1");
        }

        @Override
        public ModuloBd modulo() {
            return entorno.acceso;
        }

        @Override
        public void procesar(EventoDeCuentaRecibido evento) {
            RECIBIDOS.add(evento);
        }
    };

    @BeforeAll
    static void preparar() {
        entorno = new EntornoPlataforma(BaseDeDatosDePrueba.nuevaBaseDeDatos(), 3);
        repartidor = new Repartidor(List.of(entorno.outboxGrupo), List.of(), List.of(CONSUMIDOR), List::of,
                entorno.errores, entorno.json, entorno.reloj, 3);
    }

    @AfterAll
    static void cerrar() {
        entorno.close();
    }

    @BeforeEach
    void limpiar() {
        RECIBIDOS.clear();
    }

    static UUID publicar(UUID cuenta) {
        return ContextoActual.con(Contexto.deCuenta(cuenta, null), () -> entorno.grupo.tx().sinGrupo(() ->
                entorno.outboxGrupo.publicarDeCuenta(Evento.nuevo("grupo.cuenta-probada.v1", Map.of("cuentaId", cuenta.toString())), cuenta)));
    }

    @Test
    void sale_sin_grupo_con_la_cuenta_y_llega_una_vez() {
        UUID cuenta = Ids.nuevo();
        UUID id = publicar(cuenta);
        repartidor.repartir();
        assertThat(RECIBIDOS).singleElement().satisfies(e -> {
            assertThat(e.id()).isEqualTo(id);
            assertThat(e.cuentaId()).isEqualTo(cuenta);
        });
        String sobre = entorno.grupo.tx().sinGrupo(() -> entorno.grupo.jdbc()
                .sql("select sobre::text from outbox_cuentas where id = ?").param(id).query(String.class).single());
        assertThat(sobre).contains("\"cuentaid\"").doesNotContain("tenantid");

        // Se vuelve a entregar a la fuerza: el consumidor no actúa dos veces.
        entorno.grupo.tx().sinGrupo(() -> entorno.grupo.jdbc()
                .sql("update outbox_cuentas set entregado_en = null where id = ?").param(id).update());
        repartidor.repartir();
        assertThat(RECIBIDOS).hasSize(1);
    }

    @Test
    void si_la_transaccion_se_deshace_no_sale() {
        UUID cuenta = Ids.nuevo();
        assertThatThrownBy(() -> ContextoActual.con(Contexto.deCuenta(cuenta, null), () -> entorno.grupo.tx().sinGrupo(() -> {
            entorno.outboxGrupo.publicarDeCuenta(Evento.nuevo("grupo.cuenta-probada.v1", Map.of("cuentaId", cuenta.toString())), cuenta);
            throw new IllegalStateException("se deshace");
        }))).isInstanceOf(IllegalStateException.class);
        repartidor.repartir();
        assertThat(RECIBIDOS).isEmpty();
    }

    @Test
    void un_evento_de_grupo_no_se_puede_publicar_como_de_cuenta() {
        UUID cuenta = Ids.nuevo();
        UUID evento = Ids.nuevo();
        assertThatThrownBy(() -> ContextoActual.con(Contexto.deCuenta(cuenta, null), () -> entorno.grupo.tx().sinGrupo(() ->
                entorno.outboxGrupo.publicarDeCuenta(new Evento(evento, "grupo.prueba-hecha.v1", Map.of("cosaId", cuenta.toString())), cuenta))))
                .isInstanceOf(EventoSinGrupo.class);
        long errores = entorno.plataforma.tx().sinGrupo(() -> entorno.plataforma.jdbc()
                .sql("select count(*) from eventos_error where evento_id = ?").param(evento).query(Long.class).single());
        assertThat(errores).isEqualTo(1);
    }
}
