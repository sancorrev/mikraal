package app.mikraal.plataforma;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.id.Ids;
import app.mikraal.plataforma.outbox.ConsumidorDeEventos;
import app.mikraal.plataforma.outbox.Evento;
import app.mikraal.plataforma.outbox.EventoRecibido;
import app.mikraal.plataforma.outbox.EventoSinGrupo;
import app.mikraal.plataforma.outbox.Repartidor;
import app.mikraal.plataforma.pruebas.BaseDeDatosDePrueba;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

class OutboxTest {

    static EntornoPlataforma entorno;
    static final UUID BREZO = Ids.nuevo();
    static final UUID DRAGO = Ids.nuevo();
    static final List<EventoRecibido> RECIBIDOS = new CopyOnWriteArrayList<>();
    static Repartidor repartidor;

    /** Consumidor del módulo acceso que anota lo que recibe, y falla si el evento lo pide. */
    static final ConsumidorDeEventos CONSUMIDOR = new ConsumidorDeEventos() {
        @Override
        public String nombre() {
            return "acceso.prueba";
        }

        @Override
        public Set<String> tipos() {
            return Set.of("grupo.prueba-hecha.v1");
        }

        @Override
        public ModuloBd modulo() {
            return entorno.acceso;
        }

        @Override
        public void procesar(EventoRecibido evento) {
            if (evento.datos().path("falla").asBoolean(false)) {
                throw new IllegalStateException("fallo provocado");
            }
            RECIBIDOS.add(evento);
        }
    };

    @BeforeAll
    static void preparar() {
        entorno = new EntornoPlataforma(BaseDeDatosDePrueba.nuevaBaseDeDatos(), 3);
        repartidor = new Repartidor(List.of(entorno.outboxGrupo), List.of(CONSUMIDOR), () -> List.of(BREZO, DRAGO),
                entorno.errores, entorno.json, entorno.reloj, 3);
    }

    @AfterAll
    static void cerrar() {
        entorno.close();
    }

    @BeforeEach
    void limpiar() {
        RECIBIDOS.clear();
        entorno.reloj.restablecer();
    }

    private static UUID publicar(UUID grupo, Map<String, Object> datos) {
        return ContextoActual.con(Contexto.sistema(grupo), () -> entorno.grupo.tx().enGrupo(
                () -> entorno.outboxGrupo.publicar(Evento.nuevo("grupo.prueba-hecha.v1", datos))));
    }

    @Test
    void el_evento_sale_con_sobre_cloudevents_y_llega_al_consumidor_con_su_grupo() {
        UUID cosa = Ids.nuevo();
        UUID id = publicar(BREZO, Map.of("cosaId", cosa.toString()));
        JsonNode sobre = ContextoActual.con(Contexto.sistema(BREZO), () -> entorno.grupo.tx().enGrupo(() ->
                entorno.json.readTree(entorno.grupo.jdbc().sql("select sobre::text from outbox where id = ?")
                        .param(id).query(String.class).single())));
        assertThat(sobre.path("specversion").asString()).isEqualTo("1.0");
        assertThat(sobre.path("type").asString()).isEqualTo("grupo.prueba-hecha.v1");
        assertThat(sobre.path("source").asString()).isEqualTo("/mikraal/grupo");
        assertThat(sobre.path("tenantid").asString()).isEqualTo(BREZO.toString());
        assertThat(sobre.path("schemaversion").asInt()).isEqualTo(1);

        repartidor.repartir();

        assertThat(RECIBIDOS).singleElement().satisfies(e -> {
            assertThat(e.id()).isEqualTo(id);
            assertThat(e.tenantId()).isEqualTo(BREZO);
            assertThat(e.datos().path("cosaId").asString()).isEqualTo(cosa.toString());
        });
    }

    @Test
    void si_la_transaccion_se_deshace_no_sale_el_evento() {
        UUID cosa = Ids.nuevo();
        assertThatThrownBy(() -> ContextoActual.con(Contexto.sistema(BREZO), () -> entorno.grupo.tx().enGrupo(() -> {
            entorno.outboxGrupo.publicar(Evento.nuevo("grupo.prueba-hecha.v1", Map.of("cosaId", cosa.toString())));
            throw new IllegalStateException("se deshace");
        }))).hasMessage("se deshace");

        repartidor.repartir();

        assertThat(RECIBIDOS).noneMatch(e -> e.datos().path("cosaId").asString().equals(cosa.toString()));
        long enOutbox = ContextoActual.con(Contexto.sistema(BREZO), () -> entorno.grupo.tx().enGrupo(() ->
                entorno.grupo.jdbc().sql("select count(*) from outbox where sobre->'data'->>'cosaId' = ?")
                        .param(cosa.toString()).query(Long.class).single()));
        assertThat(enOutbox).isZero();
    }

    @Test
    void si_el_consumidor_recibe_dos_veces_el_mismo_evento_actua_una_vez() {
        UUID id = publicar(DRAGO, Map.of("cosaId", Ids.nuevo().toString()));
        repartidor.repartir();
        // Simula una segunda entrega (por ejemplo, la instancia cayó antes de marcarlo entregado).
        ContextoActual.con(Contexto.sistema(DRAGO), () -> entorno.grupo.tx().enGrupo(() ->
                entorno.grupo.jdbc().sql("update outbox set entregado_en = null where id = ?").param(id).update()));
        repartidor.repartir();

        assertThat(RECIBIDOS).filteredOn(e -> e.id().equals(id)).hasSize(1);
        long procesados = ContextoActual.con(Contexto.sistema(DRAGO), () -> entorno.acceso.tx().enGrupo(() ->
                entorno.acceso.jdbc().sql("select count(*) from eventos_procesados where evento_id = ?")
                        .param(id).query(Long.class).single()));
        assertThat(procesados).isEqualTo(1);
    }

    @Test
    void un_consumidor_que_falla_se_reintenta_y_al_agotar_los_intentos_va_a_errores() {
        UUID id = publicar(BREZO, Map.of("cosaId", Ids.nuevo().toString(), "falla", true));
        repartidor.repartir();
        assertThat(estado(id)).containsEntry("intentos", 1).containsEntry("fallido", false);
        // Antes de la espera no se reintenta.
        repartidor.repartir();
        assertThat(estado(id)).containsEntry("intentos", 1);
        // Pasado el tiempo de espera, sí; al tercer intento queda fallido.
        entorno.reloj.fijar(entorno.reloj.instant().plus(Duration.ofHours(2)));
        repartidor.repartir();
        entorno.reloj.fijar(entorno.reloj.instant().plus(Duration.ofHours(2)));
        repartidor.repartir();
        assertThat(estado(id)).containsEntry("intentos", 3).containsEntry("fallido", true);
        assertThat(errores(id)).isEqualTo(1);
    }

    @Test
    void un_evento_sin_grupo_va_a_la_tabla_de_errores_y_no_se_publica() {
        UUID antes = Ids.nuevo();
        assertThatThrownBy(() -> entorno.grupo.tx().sinGrupo(() ->
                entorno.outboxGrupo.publicar(new Evento(antes, "grupo.prueba-hecha.v1", Map.of("cosaId", antes.toString())))))
                .isInstanceOf(EventoSinGrupo.class);
        assertThat(errores(antes)).isEqualTo(1);
    }

    @Test
    void un_evento_que_no_cumple_su_esquema_o_sin_esquema_no_se_publica() {
        assertThatThrownBy(() -> publicar(BREZO, Map.of("otro", "x"))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> ContextoActual.con(Contexto.sistema(BREZO), () -> entorno.grupo.tx().enGrupo(
                () -> entorno.outboxGrupo.publicar(Evento.nuevo("grupo.no-existe.v1", Map.of())))))
                .hasMessageContaining("No hay esquema");
    }

    @Test
    void cada_pasada_recorre_los_grupos_de_uno_en_uno_y_cada_evento_llega_con_su_grupo() {
        UUID b = publicar(BREZO, Map.of("cosaId", Ids.nuevo().toString()));
        UUID d = publicar(DRAGO, Map.of("cosaId", Ids.nuevo().toString()));
        repartidor.repartir();
        assertThat(RECIBIDOS).anySatisfy(e -> assertThat(e.id().equals(b) && e.tenantId().equals(BREZO)).isTrue());
        assertThat(RECIBIDOS).anySatisfy(e -> assertThat(e.id().equals(d) && e.tenantId().equals(DRAGO)).isTrue());
    }

    private static Map<String, Object> estado(UUID id) {
        return ContextoActual.con(Contexto.sistema(BREZO), () -> entorno.grupo.tx().enGrupo(() ->
                entorno.grupo.jdbc().sql("select intentos, fallido_en is not null as fallido from outbox where id = ?")
                        .param(id).query((rs, n) -> Map.<String, Object>of("intentos", rs.getInt(1), "fallido", rs.getBoolean(2)))
                        .single()));
    }

    private static long errores(UUID eventoId) {
        return entorno.plataforma.tx().sinGrupo(() -> entorno.plataforma.jdbc()
                .sql("select count(*) from eventos_error where evento_id = ?").param(eventoId).query(Long.class).single());
    }
}
