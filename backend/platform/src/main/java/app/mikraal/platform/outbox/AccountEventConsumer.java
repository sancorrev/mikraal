package app.mikraal.platform.outbox;

import app.mikraal.platform.db.ModuleDb;
import java.util.Set;

/**
 * Consumer of account events (without group). The dispatcher calls {@link #process} in a new transaction without
 * group of the consumer's module, with the event's account as the context's, and records the event in
 * {@code processed_account_events} in that same transaction: if it arrives twice, it acts only once.
 */
public interface AccountEventConsumer {

    String name();

    Set<String> types();

    ModuleDb module();

    void process(AccountEventReceived event);
}
