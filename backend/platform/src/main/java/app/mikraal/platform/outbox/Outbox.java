package app.mikraal.platform.outbox;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.CurrentContext;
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
 * A module's outbox. {@link #publish} writes the event to the {@code <module>.outbox} table inside the
 * module's open transaction: if the transaction rolls back, the event does not leave.
 *
 * <p>The envelope follows CloudEvents 1.0 with two extensions: {@code tenantid} and {@code schemaversion}.
 */
public class Outbox {

    private final ModuleDb module;
    private final SchemaRegistry schemas;
    private final EventErrors errors;
    private final JsonMapper json;
    private final Clock clock;

    public Outbox(ModuleDb module, SchemaRegistry schemas, EventErrors errors, JsonMapper json,
                  Clock clock) {
        this.module = module;
        this.schemas = schemas;
        this.errors = errors;
        this.json = json;
        this.clock = clock;
    }

    public ModuleDb module() {
        return module;
    }

    public UUID publish(Event event) {
        if (!event.sourceModule().equals(module.name())) {
            throw new IllegalArgumentException("Module " + module.name() + " does not publish " + event.type());
        }
        if (!TransactionSynchronizationManager.hasResource(module.dataSource())) {
            throw new IllegalStateException("An event is published inside a transaction of module " + module.name());
        }
        Optional<UUID> tenant = CurrentContext.tenantId();
        if (tenant.isEmpty()) {
            errors.register(module.name(), event.type(), event.id(), null, "no-group");
            throw new EventWithoutGroup(event.type());
        }
        JsonNode data = json.valueToTree(event.data());
        schemas.validate(event.type(), data);
        Instant now = clock.instant();
        Map<String, Object> over = over(event, data, now);
        over.put("tenantid", tenant.get().toString());
        module.jdbc()
                .sql("insert into outbox (id, tenant_id, type, schema_version, envelope, created_at, next_attempt_at) "
                     + "values (?, ?, ?, ?, ?::jsonb, ?, ?)")
                .params(event.id(), tenant.get(), event.type(), event.version(), json.writeValueAsString(over),
                        Timestamp.from(now), Timestamp.from(now))
                .update();
        return event.id();
    }

    /**
     * Publishes an account event: it is about the account, unique on the platform, and not about a group. It carries the
     * {@code accountid} extension instead of {@code tenantid}. Only types marked in their schema with
     * {@code "x-scope": "account"} can be published this way: the rest require a group.
     */
    public UUID publishFromAccount(Event event, UUID accountId) {
        if (!event.sourceModule().equals(module.name())) {
            throw new IllegalArgumentException("Module " + module.name() + " does not publish " + event.type());
        }
        if (!TransactionSynchronizationManager.hasResource(module.dataSource())) {
            throw new IllegalStateException("An event is published inside a transaction of module " + module.name());
        }
        if (!schemas.isAccount(event.type())) {
            errors.register(module.name(), event.type(), event.id(), null, "not-an-account-event");
            throw new EventWithoutGroup(event.type());
        }
        JsonNode data = json.valueToTree(event.data());
        schemas.validate(event.type(), data);
        Instant now = clock.instant();
        Map<String, Object> over = over(event, data, now);
        over.put("accountid", accountId.toString());
        module.jdbc()
                .sql("insert into account_outbox (id, account_id, type, schema_version, envelope, created_at, next_attempt_at) "
                     + "values (?, ?, ?, ?, ?::jsonb, ?, ?)")
                .params(event.id(), accountId, event.type(), event.version(), json.writeValueAsString(over),
                        Timestamp.from(now), Timestamp.from(now))
                .update();
        return event.id();
    }

    private Map<String, Object> over(Event event, JsonNode data, Instant now) {
        Map<String, Object> over = new LinkedHashMap<>();
        over.put("specversion", "1.0");
        over.put("id", event.id().toString());
        over.put("source", "/mikraal/" + module.name());
        over.put("type", event.type());
        over.put("time", now.toString());
        over.put("datacontenttype", "application/json");
        over.put("schemaversion", event.version());
        over.put("data", data);
        return over;
    }
}
