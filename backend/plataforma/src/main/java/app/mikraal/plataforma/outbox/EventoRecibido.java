package app.mikraal.plataforma.outbox;

import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/** Evento tal como lo recibe un consumidor, ya deserializado del sobre CloudEvents. */
public record EventoRecibido(UUID id, String tipo, int schemaVersion, UUID tenantId, Instant hora, JsonNode datos) {
}
