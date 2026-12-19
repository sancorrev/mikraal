package app.mikraal.platform.outbox;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.id.Ids;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Log of problematic events (without group, without a consumer accepting it after the retries) in
 * {@code platform.event_errors}, and an alert in the log. The event content is never stored or logged.
 */
public class EventErrors {

    private static final Logger LOG = LoggerFactory.getLogger(EventErrors.class);

    private final ModuleDb platform;
    private final Clock clock;

    public EventErrors(ModuleDb platform, Clock clock) {
        this.platform = platform;
        this.clock = clock;
    }

    public void register(String origin, String type, UUID eventId, UUID tenantId, String reason) {
        LOG.error("ALERT failed event origin={} type={} event={} reason={}", origin, type, eventId, reason);
        platform.tx().withoutGroupNew(() -> platform.jdbc()
                .sql("""
                     insert into platform.event_errors (id, origin, type, event_id, tenant_id, reason, registered_at)
                     values (?, ?, ?, ?, ?, ?, ?)""")
                .params(Ids.newId(), origin, type, eventId, tenantId, reason, Timestamp.from(clock.instant()))
                .update());
    }
}
