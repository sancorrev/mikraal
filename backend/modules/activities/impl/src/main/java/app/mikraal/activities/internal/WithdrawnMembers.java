package app.mikraal.activities.internal;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.EventConsumer;
import app.mikraal.platform.outbox.EventReceived;
import java.util.Set;
import java.util.UUID;

/** Package 12. Whoever leaves the group leaves the activities they were signed up for, and their place to the next. */
class WithdrawnMembers implements EventConsumer {

    private final ModuleDb db;
    private final ActivitySignupsJdbc signups;

    WithdrawnMembers(ModuleDb db, ActivitySignupsJdbc signups) {
        this.db = db;
        this.signups = signups;
    }

    @Override
    public String name() {
        return "activities.withdrawn-members";
    }

    @Override
    public Set<String> types() {
        return Set.of("groups.person-withdrawn.v1");
    }

    @Override
    public ModuleDb module() {
        return db;
    }

    @Override
    public void process(EventReceived event) {
        signups.withdraw(UUID.fromString(event.data().path("memberId").asString()));
    }
}
