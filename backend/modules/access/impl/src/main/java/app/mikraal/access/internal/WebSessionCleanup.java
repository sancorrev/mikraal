package app.mikraal.access.internal;

import app.mikraal.access.api.WebSessions;
import java.time.Duration;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Every so often, deletes the browser sessions and the sign-in attempts that have expired. */
final class WebSessionCleanup implements AutoCloseable {

    private static final Logger LOG = LoggerFactory.getLogger(WebSessionCleanup.class);

    private final ScheduledExecutorService executor;

    /** An interval of 0 never runs it. */
    WebSessionCleanup(WebSessions sessions, Duration interval) {
        this.executor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "web-session-cleanup");
            t.setDaemon(true);
            return t;
        });
        if (interval.isPositive()) {
            executor.scheduleWithFixedDelay(() -> {
                try {
                    sessions.removeExpired();
                } catch (RuntimeException e) {
                    LOG.error("ALERT could not delete the expired sessions: {}", e.getClass().getSimpleName());
                }
            }, interval.toMillis(), interval.toMillis(), TimeUnit.MILLISECONDS);
        }
    }

    @Override
    public void close() {
        executor.shutdownNow();
    }
}
