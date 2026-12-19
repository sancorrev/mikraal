package app.mikraal.platform.outbox;

import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/** Account event as a consumer receives it. */
public record AccountEventReceived(UUID id, String type, int schemaVersion, UUID accountId, Instant hour, JsonNode data) {
}
