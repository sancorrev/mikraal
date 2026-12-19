package app.mikraal.plataforma.outbox;

import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Entrega dentro del proceso los eventos de los outbox de todos los módulos.
 *
 * <ul>
 *   <li>Recorre los grupos de uno en uno, con el grupo fijado en el contexto: RLS limita cada pasada a ese grupo.</li>
 *   <li>Cada evento se bloquea con {@code FOR UPDATE SKIP LOCKED}, así que varias instancias no lo entregan a la vez.</li>
 *   <li>Cada consumidor lo procesa en una transacción nueva de su módulo y lo anota en {@code eventos_procesados}
 *       en esa misma transacción: un evento repetido se procesa una vez.</li>
 *   <li>Si un consumidor falla, se reintenta con espera creciente; tras {@code maxIntentos} el evento queda fallido,
 *       se registra en {@code eventos_error} y se emite una alerta.</li>
 * </ul>
 */
public class Repartidor implements AutoCloseable {

    private static final Logger LOG = LoggerFactory.getLogger(Repartidor.class);
    private static final int LOTE_POR_GRUPO = 100;

    private final List<Outbox> outboxes;
    private final List<ConsumidorDeEventos> consumidores;
    private final List<ConsumidorDeEventosDeCuenta> consumidoresDeCuenta;
    private final FuenteDeGrupos grupos;
    private final ErroresDeEventos errores;
    private final JsonMapper json;
    private final Clock reloj;
    private final int maxIntentos;
    private ScheduledExecutorService planificador;

    public Repartidor(List<Outbox> outboxes, List<ConsumidorDeEventos> consumidores, FuenteDeGrupos grupos,
                      ErroresDeEventos errores, JsonMapper json, Clock reloj, int maxIntentos) {
        this(outboxes, consumidores, List.of(), grupos, errores, json, reloj, maxIntentos);
    }

    public Repartidor(List<Outbox> outboxes, List<ConsumidorDeEventos> consumidores,
                      List<ConsumidorDeEventosDeCuenta> consumidoresDeCuenta, FuenteDeGrupos grupos,
                      ErroresDeEventos errores, JsonMapper json, Clock reloj, int maxIntentos) {
        this.outboxes = List.copyOf(outboxes);
        this.consumidores = List.copyOf(consumidores);
        this.consumidoresDeCuenta = List.copyOf(consumidoresDeCuenta);
        this.grupos = grupos;
        this.errores = errores;
        this.json = json;
        this.reloj = reloj;
        this.maxIntentos = maxIntentos;
    }

    public synchronized void arrancar(Duration intervalo) {
        if (planificador != null) {
            return;
        }
        planificador = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "repartidor-eventos");
            t.setDaemon(true);
            return t;
        });
        planificador.scheduleWithFixedDelay(this::repartirSinFallar, intervalo.toMillis(), intervalo.toMillis(),
                TimeUnit.MILLISECONDS);
    }

    @Override
    public synchronized void close() {
        if (planificador != null) {
            planificador.shutdownNow();
            planificador = null;
        }
    }

    private void repartirSinFallar() {
        try {
            repartir();
        } catch (RuntimeException e) {
            LOG.error("ALERTA fallo del repartidor de eventos: {}", e.getClass().getSimpleName());
        }
    }

    /** Una pasada completa por todos los grupos y outbox. Devuelve cuántos eventos se han tratado. */
    public int repartir() {
        int tratados = 0;
        for (UUID tenant : grupos.idsDeGrupos()) {
            Contexto sistema = Contexto.sistema(tenant);
            for (Outbox outbox : outboxes) {
                tratados += ContextoActual.con(sistema, () -> repartirGrupo(outbox));
            }
        }
        // Eventos de cuenta: sin grupo, cada uno en su transacción.
        for (Outbox outbox : outboxes) {
            int n = 0;
            while (n < LOTE_POR_GRUPO && Boolean.TRUE.equals(outbox.modulo().tx().sinGrupoNueva(() -> tratarUnoDeCuenta(outbox)))) {
                n++;
            }
            tratados += n;
        }
        return tratados;
    }

    private boolean tratarUnoDeCuenta(Outbox outbox) {
        Optional<Pendiente> fila = outbox.modulo().jdbc()
                .sql("""
                     select id, tipo, schema_version, sobre::text as sobre, intentos from outbox_cuentas
                     where entregado_en is null and fallido_en is null and proximo_intento <= ?
                     order by id limit 1 for update skip locked""")
                .param(Timestamp.from(reloj.instant()))
                .query((rs, n) -> new Pendiente(rs.getObject("id", UUID.class), rs.getString("tipo"),
                        rs.getInt("schema_version"), rs.getString("sobre"), rs.getInt("intentos")))
                .optional();
        if (fila.isEmpty()) {
            return false;
        }
        Pendiente p = fila.get();
        try {
            JsonNode sobre = json.readTree(p.sobre());
            EventoDeCuentaRecibido evento = new EventoDeCuentaRecibido(p.id(), p.tipo(), p.version(),
                    UUID.fromString(sobre.path("cuentaid").asString()), Instant.parse(sobre.path("time").asString()),
                    sobre.path("data"));
            for (ConsumidorDeEventosDeCuenta c : consumidoresDeCuenta) {
                if (c.tipos().contains(p.tipo())) {
                    c.modulo().tx().sinGrupoNueva(() -> {
                        int nuevo = c.modulo().jdbc().sql("""
                                insert into eventos_cuenta_procesados (consumidor, evento_id, cuenta_id, procesado_en)
                                values (?, ?, ?, ?) on conflict do nothing""")
                                .params(c.nombre(), evento.id(), evento.cuentaId(), Timestamp.from(reloj.instant()))
                                .update();
                        if (nuevo == 1) {
                            c.procesar(evento);
                        }
                        return null;
                    });
                }
            }
            outbox.modulo().jdbc().sql("update outbox_cuentas set entregado_en = ?, intentos = intentos + 1 where id = ?")
                    .params(Timestamp.from(reloj.instant()), p.id()).update();
        } catch (RuntimeException e) {
            int intentos = p.intentos() + 1;
            String motivo = e.getClass().getSimpleName();
            if (intentos >= maxIntentos) {
                outbox.modulo().jdbc().sql("update outbox_cuentas set intentos = ?, ultimo_error = ?, fallido_en = ? where id = ?")
                        .params(intentos, motivo, Timestamp.from(reloj.instant()), p.id()).update();
                errores.registrar(outbox.modulo().nombre(), p.tipo(), p.id(), null, motivo);
            } else {
                Duration espera = Duration.ofSeconds(Math.min(3600, 1L << Math.min(intentos, 12)));
                outbox.modulo().jdbc().sql("update outbox_cuentas set intentos = ?, ultimo_error = ?, proximo_intento = ? where id = ?")
                        .params(intentos, motivo, Timestamp.from(reloj.instant().plus(espera)), p.id()).update();
            }
        }
        return true;
    }

    private int repartirGrupo(Outbox outbox) {
        int tratados = 0;
        while (tratados < LOTE_POR_GRUPO && Boolean.TRUE.equals(outbox.modulo().tx().enGrupoNueva(() -> tratarUno(outbox)))) {
            tratados++;
        }
        return tratados;
    }

    private record Pendiente(UUID id, String tipo, int version, String sobre, int intentos) {
    }

    private boolean tratarUno(Outbox outbox) {
        Instant ahora = reloj.instant();
        Optional<Pendiente> fila = outbox.modulo().jdbc()
                .sql("""
                     select id, tipo, schema_version, sobre::text as sobre, intentos from outbox
                     where entregado_en is null and fallido_en is null and proximo_intento <= ?
                     order by id limit 1 for update skip locked""")
                .param(Timestamp.from(ahora))
                .query((rs, n) -> new Pendiente(rs.getObject("id", UUID.class), rs.getString("tipo"),
                        rs.getInt("schema_version"), rs.getString("sobre"), rs.getInt("intentos")))
                .optional();
        if (fila.isEmpty()) {
            return false;
        }
        Pendiente p = fila.get();
        try {
            EventoRecibido evento = leer(p);
            for (ConsumidorDeEventos c : consumidores) {
                if (c.tipos().contains(p.tipo())) {
                    entregar(c, evento);
                }
            }
            outbox.modulo().jdbc().sql("update outbox set entregado_en = ?, intentos = intentos + 1 where id = ?")
                    .params(Timestamp.from(reloj.instant()), p.id()).update();
        } catch (RuntimeException e) {
            fallo(outbox, p, e);
        }
        return true;
    }

    private EventoRecibido leer(Pendiente p) {
        JsonNode sobre = json.readTree(p.sobre());
        String tenant = sobre.path("tenantid").asString(null);
        UUID tenantActual = ContextoActual.tenantObligatorio();
        if (tenant == null || !tenant.equals(tenantActual.toString())) {
            throw new EventoSinGrupo(p.tipo());
        }
        return new EventoRecibido(p.id(), p.tipo(), p.version(), tenantActual,
                Instant.parse(sobre.path("time").asString()), sobre.path("data"));
    }

    private void entregar(ConsumidorDeEventos consumidor, EventoRecibido evento) {
        consumidor.modulo().tx().enGrupoNueva(() -> {
            int nuevo = consumidor.modulo().jdbc()
                    .sql("""
                         insert into eventos_procesados (tenant_id, consumidor, evento_id, procesado_en)
                         values (?, ?, ?, ?) on conflict do nothing""")
                    .params(evento.tenantId(), consumidor.nombre(), evento.id(), Timestamp.from(reloj.instant()))
                    .update();
            if (nuevo == 1) {
                consumidor.procesar(evento);
            }
        });
    }

    private void fallo(Outbox outbox, Pendiente p, RuntimeException e) {
        int intentos = p.intentos() + 1;
        String motivo = e.getClass().getSimpleName();
        UUID tenant = ContextoActual.tenantObligatorio();
        if (e instanceof EventoSinGrupo || intentos >= maxIntentos) {
            outbox.modulo().jdbc()
                    .sql("update outbox set intentos = ?, ultimo_error = ?, fallido_en = ? where id = ?")
                    .params(intentos, motivo, Timestamp.from(reloj.instant()), p.id()).update();
            errores.registrar(outbox.modulo().nombre(), p.tipo(), p.id(), tenant, motivo);
        } else {
            Duration espera = Duration.ofSeconds(Math.min(3600, 1L << Math.min(intentos, 12)));
            outbox.modulo().jdbc()
                    .sql("update outbox set intentos = ?, ultimo_error = ?, proximo_intento = ? where id = ?")
                    .params(intentos, motivo, Timestamp.from(reloj.instant().plus(espera)), p.id()).update();
            LOG.warn("Reintento de evento tipo={} evento={} intento={} motivo={}", p.tipo(), p.id(), intentos, motivo);
        }
    }
}
