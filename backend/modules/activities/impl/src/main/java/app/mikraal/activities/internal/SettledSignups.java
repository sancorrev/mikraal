package app.mikraal.activities.internal;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.EventConsumer;
import app.mikraal.platform.outbox.EventReceived;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.Set;
import java.util.UUID;

/**
 * Package 13. A signup whose price is paid whole, or that the treasury decided not to ask for, no longer lacks it. If it
 * was marked as paid by mistake (package 17), it does again.
 */
class SettledSignups implements EventConsumer {

    private final ModuleDb db;
    private final Clock clock;

    SettledSignups(ModuleDb db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    @Override
    public String name() {
        return "activities.settled-signups";
    }

    @Override
    public Set<String> types() {
        return Set.of("treasury.payment-verified.v1", "treasury.payment-waived.v1", "treasury.payment-reopened.v1");
    }

    @Override
    public ModuleDb module() {
        return db;
    }

    @Override
    public void process(EventReceived event) {
        if (!event.data().hasNonNull("signupId")) {
            return;
        }
        UUID signup = UUID.fromString(event.data().path("signupId").asString());
        if ("treasury.payment-reopened.v1".equals(event.type())) {
            db.jdbc().sql("update activity_signup set payment_settled_at = null where id = ?").param(signup).update();
        } else if (event.data().path("signupSettled").asBoolean(true)) {
            db.jdbc().sql("update activity_signup set payment_settled_at = ? where id = ? and payment_settled_at is null")
                    .params(Timestamp.from(clock.instant()), signup).update();
        }
    }
}
