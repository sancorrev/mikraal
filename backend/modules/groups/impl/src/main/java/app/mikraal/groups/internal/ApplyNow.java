package app.mikraal.groups.internal;

import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.outbox.Dispatcher;
import java.util.function.BooleanSupplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;

/**
 * Package 03. Permissions change through events, but removing a right cannot leave a window open:
 * after the change commits, pending events are dispatched on this same thread and the result is checked.
 * If not confirmed in time, 503 {@code permissions-unavailable}: the change is already stored and the event will
 * keep being delivered, but the requester knows it has not been applied yet.
 */
class ApplyNow {

    private static final Logger LOG = LoggerFactory.getLogger(ApplyNow.class);
    private static final int ATTEMPTS = 20;

    private final ObjectProvider<Dispatcher> dispatcher;

    ApplyNow(ObjectProvider<Dispatcher> dispatcher) {
        this.dispatcher = dispatcher;
    }

    void to(BooleanSupplier applied) {
        for (int i = 0; i < ATTEMPTS; i++) {
            dispatcher.getObject().dispatch();
            if (applied.getAsBoolean()) {
                return;
            }
            try {
                Thread.sleep(50L * (i + 1));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        LOG.error("ALERT a permission change was not confirmed in time");
        throw new BusinessError("permissions-unavailable", 503);
    }

    void dispatch() {
        dispatcher.getObject().dispatch();
    }
}
