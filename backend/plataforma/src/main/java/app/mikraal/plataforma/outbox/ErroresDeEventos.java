package app.mikraal.plataforma.outbox;

import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.id.Ids;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Registro de eventos con problemas (sin grupo, sin consumidor que lo acepte tras los reintentos) en
 * {@code plataforma.eventos_error}, y alerta en el log. Nunca se guarda ni se registra el contenido del evento.
 */
public class ErroresDeEventos {

    private static final Logger LOG = LoggerFactory.getLogger(ErroresDeEventos.class);

    private final ModuloBd plataforma;
    private final Clock reloj;

    public ErroresDeEventos(ModuloBd plataforma, Clock reloj) {
        this.plataforma = plataforma;
        this.reloj = reloj;
    }

    public void registrar(String origen, String tipo, UUID eventoId, UUID tenantId, String motivo) {
        LOG.error("ALERTA evento con error origen={} tipo={} evento={} motivo={}", origen, tipo, eventoId, motivo);
        plataforma.tx().sinGrupoNueva(() -> plataforma.jdbc()
                .sql("""
                     insert into plataforma.eventos_error (id, origen, tipo, evento_id, tenant_id, motivo, registrado_en)
                     values (?, ?, ?, ?, ?, ?, ?)""")
                .params(Ids.nuevo(), origen, tipo, eventoId, tenantId, motivo, Timestamp.from(reloj.instant()))
                .update());
    }
}
