package app.mikraal.platform.tasks;

import java.time.Duration;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Something the backend does on its own every so often, in a thread of its own. A failure is logged and it goes on. */
public final class PeriodicTask implements AutoCloseable {

    private static final Logger LOG = LoggerFactory.getLogger(PeriodicTask.class);

    private final ScheduledExecutorService executor;

    /** An interval of 0 never runs it. */
    public PeriodicTask(String name, Duration interval, Runnable action) {
        this.executor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, name);
            t.setDaemon(true);
            return t;
        });
        if (interval.isPositive()) {
            executor.scheduleWithFixedDelay(() -> {
                try {
                    action.run();
                } catch (RuntimeException e) {
                    LOG.error("ALERT a periodic task failed: task={} reason={}", name, e.getClass().getSimpleName());
                }
            }, interval.toMillis(), interval.toMillis(), TimeUnit.MILLISECONDS);
        }
    }

    @Override
    public void close() {
        executor.shutdownNow();
    }
}
