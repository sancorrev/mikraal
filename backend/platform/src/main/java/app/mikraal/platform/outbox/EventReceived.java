package app.mikraal.platform.outbox;

import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/** Event as a consumer receives it, already deserialized from the CloudEvents envelope. */
public record EventReceived(UUID id, String type, int schemaVersion, UUID tenantId, Instant hour, JsonNode data) {
}
