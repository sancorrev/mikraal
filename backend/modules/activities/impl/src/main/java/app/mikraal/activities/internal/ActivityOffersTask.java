package app.mikraal.activities.internal;

import app.mikraal.activities.api.ActivityOffers;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.outbox.GroupSource;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Package 12. Goes through the offered places every little while. Several servers at once do not get in each other's way. */
class ActivityOffersTask implements ActivityOffers, AutoCloseable {

    private static final Logger LOG = LoggerFactory.getLogger(ActivityOffersTask.class);

    private final ActivitySignupsJdbc signups;
    private final GroupSource source;
    private ScheduledExecutorService executor;

    ActivityOffersTask(ActivitySignupsJdbc signups, GroupSource source) {
        this.signups = signups;
        this.source = source;
    }

    synchronized void start(Duration interval) {
        executor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "activity-offers");
            t.setDaemon(true);
            return t;
        });
        executor.scheduleWithFixedDelay(() -> {
            try {
                expire();
            } catch (RuntimeException e) {
                LOG.error("ALERT could not go through the offered places: {}", e.getClass().getSimpleName());
            }
        }, interval.toMillis(), interval.toMillis(), TimeUnit.MILLISECONDS);
    }

    @Override
    public synchronized void close() {
        if (executor != null) {
            executor.shutdownNow();
            executor = null;
        }
    }

    @Override
    public int expire() {
        int n = 0;
        for (UUID tenant : source.groupIds()) {
            try {
                n += CurrentContext.with(Context.system(tenant), signups::expireOffers);
            } catch (RuntimeException e) {
                LOG.error("ALERT could not go through the offered places of a group: group={} reason={}", tenant, e.getClass().getSimpleName());
            }
        }
        return n;
    }
}
