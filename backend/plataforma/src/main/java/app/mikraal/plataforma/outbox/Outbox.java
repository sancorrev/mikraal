package app.mikraal.plataforma.outbox;

import app.mikraal.plataforma.bd.ModuloBd;
import app.mikraal.plataforma.contexto.ContextoActual;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Outbox de un módulo. {@link #publicar} escribe el evento en la tabla {@code <modulo>.outbox} dentro de la
 * transacción abierta del módulo: si la transacción se deshace, el evento no sale.
 *
 * <p>El sobre sigue CloudEvents 1.0 con dos extensiones: {@code tenantid} y {@code schemaversion}.
 */
public class Outbox {

    private final ModuloBd modulo;
    private final RegistroDeEsquemas esquemas;
    private final ErroresDeEventos errores;
    private final JsonMapper json;
    private final Clock reloj;

    public Outbox(ModuloBd modulo, RegistroDeEsquemas esquemas, ErroresDeEventos errores, JsonMapper json,
                  Clock reloj) {
        this.modulo = modulo;
        this.esquemas = esquemas;
        this.errores = errores;
        this.json = json;
        this.reloj = reloj;
    }

    public ModuloBd modulo() {
        return modulo;
    }

    public UUID publicar(Evento evento) {
        if (!evento.moduloOrigen().equals(modulo.nombre())) {
            throw new IllegalArgumentException("El módulo " + modulo.nombre() + " no publica " + evento.tipo());
        }
        if (!TransactionSynchronizationManager.hasResource(modulo.dataSource())) {
            throw new IllegalStateException("Un evento se publica dentro de una transacción del módulo " + modulo.nombre());
        }
        Optional<UUID> tenant = ContextoActual.tenantId();
        if (tenant.isEmpty()) {
            errores.registrar(modulo.nombre(), evento.tipo(), evento.id(), null, "sin-grupo");
            throw new EventoSinGrupo(evento.tipo());
        }
        JsonNode datos = json.valueToTree(evento.datos());
        esquemas.validar(evento.tipo(), datos);
        Instant ahora = reloj.instant();
        Map<String, Object> sobre = new LinkedHashMap<>();
        sobre.put("specversion", "1.0");
        sobre.put("id", evento.id().toString());
        sobre.put("source", "/mikraal/" + modulo.nombre());
        sobre.put("type", evento.tipo());
        sobre.put("time", ahora.toString());
        sobre.put("datacontenttype", "application/json");
        sobre.put("tenantid", tenant.get().toString());
        sobre.put("schemaversion", evento.version());
        sobre.put("data", datos);
        modulo.jdbc()
                .sql("insert into outbox (id, tenant_id, tipo, schema_version, sobre, creado_en, proximo_intento) "
                     + "values (?, ?, ?, ?, ?::jsonb, ?, ?)")
                .params(evento.id(), tenant.get(), evento.tipo(), evento.version(), json.writeValueAsString(sobre),
                        Timestamp.from(ahora), Timestamp.from(ahora))
                .update();
        return evento.id();
    }
}
