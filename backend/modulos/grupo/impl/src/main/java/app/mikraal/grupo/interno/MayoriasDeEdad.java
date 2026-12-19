package app.mikraal.grupo.interno;

import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.Contexto;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.outbox.Evento;
import app.mikraal.plataforma.outbox.FuenteDeGrupos;
import app.mikraal.plataforma.outbox.Outbox;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Paquete 03. Publica {@code grupo.mayoria-de-edad-alcanzada.v1} una sola vez por educando con pertenencia vigente
 * que ha cumplido 18 años en la hora de su grupo. No corta nada: los tutores conservan sus derechos.
 */
class MayoriasDeEdad implements app.mikraal.grupo.api.RevisionDeMayorias, AutoCloseable {

    private static final Logger LOG = LoggerFactory.getLogger(MayoriasDeEdad.class);

    private final ModuloBd bd;
    private final Outbox outbox;
    private final Lecturas lecturas;
    private final FuenteDeGrupos grupos;
    private ScheduledExecutorService ejecutor;

    MayoriasDeEdad(ModuloBd bd, Outbox outbox, Lecturas lecturas, FuenteDeGrupos grupos) {
        this.bd = bd;
        this.outbox = outbox;
        this.lecturas = lecturas;
        this.grupos = grupos;
    }

    synchronized void arrancar(Duration intervalo) {
        ejecutor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "mayorias-de-edad");
            t.setDaemon(true);
            return t;
        });
        ejecutor.scheduleWithFixedDelay(() -> {
            try {
                revisar();
            } catch (RuntimeException e) {
                LOG.error("ALERTA no se han podido revisar las mayorías de edad: {}", e.getClass().getSimpleName());
            }
        }, intervalo.toMillis(), intervalo.toMillis(), TimeUnit.MILLISECONDS);
    }

    /** Devuelve cuántos eventos ha publicado. Idempotente. */
    @Override
    public int revisar() {
        int n = 0;
        for (UUID tenant : grupos.idsDeGrupos()) {
            n += ContextoActual.con(Contexto.sistema(tenant), () -> bd.tx().enGrupoNueva(this::revisarGrupo));
        }
        return n;
    }

    private int revisarGrupo() {
        LocalDate hoy = lecturas.hoy();
        Timestamp ahora = lecturas.ahora();
        List<UUID> nuevos = bd.jdbc().sql("""
                select distinct p.id from persona p join pertenencia pe on pe.persona_id = p.id
                where pe.rol = 'educando' and pe.desde <= ? and (pe.hasta is null or pe.hasta > ?)
                  and p.borrado_en is null and p.fecha_nacimiento <= ?
                  and not exists (select 1 from mayoria_alcanzada m where m.persona_id = p.id)""")
                .params(ahora, ahora, hoy.minusYears(18)).query(UUID.class).list();
        for (UUID persona : nuevos) {
            bd.jdbc().sql("""
                    insert into mayoria_alcanzada (tenant_id, persona_id, alcanzada_en)
                    values (nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?)""")
                    .params(persona, ahora).update();
            outbox.publicar(Evento.nuevo("grupo.mayoria-de-edad-alcanzada.v1", Map.of("personaId", persona)));
        }
        return nuevos.size();
    }

    @Override
    public synchronized void close() {
        if (ejecutor != null) {
            ejecutor.shutdownNow();
        }
    }
}
