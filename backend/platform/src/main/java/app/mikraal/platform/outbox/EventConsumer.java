package app.mikraal.platform.outbox;

import app.mikraal.platform.db.ModuleDb;
import java.util.Set;

/**
 * In-process event consumer. The dispatcher calls {@link #process} inside a new transaction
 * of the consumer's module, with the event's group set, and records the event as processed in that
 * same transaction: if the event arrives twice, it acts only once.
 */
public interface EventConsumer {

    /** Stable name. Changing it makes pending events be processed again. */
    String name();

    Set<String> types();

    /** Module the consumer belongs to: processed events are recorded in its schema. */
    ModuleDb module();

    void process(EventReceived event);
}
