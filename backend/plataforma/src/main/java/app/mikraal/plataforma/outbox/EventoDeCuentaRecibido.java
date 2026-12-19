package app.mikraal.plataforma.outbox;

import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/** Evento de cuenta tal como lo recibe un consumidor. */
public record EventoDeCuentaRecibido(UUID id, String tipo, int schemaVersion, UUID cuentaId, Instant hora, JsonNode datos) {
}
