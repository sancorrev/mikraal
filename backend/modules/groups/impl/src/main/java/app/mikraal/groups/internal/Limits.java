package app.mikraal.groups.internal;

import app.mikraal.platform.errors.BusinessError;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Package 04. In-memory per-account query limit (search and links, S44): sliding window. With a single
 * process it is enough; with several, each counts its own, which at most multiplies the limit.
 */
class Limits {

    private final Clock clock;
    private final Map<String, Deque<Instant>> usage = new ConcurrentHashMap<>();

    Limits(Clock clock) {
        this.clock = clock;
    }

    void check(String key, int max, Duration window) {
        Instant now = clock.instant();
        Deque<Instant> d = usage.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (d) {
            while (!d.isEmpty() && d.peekFirst().isBefore(now.minus(window))) {
                d.pollFirst();
            }
            if (d.size() >= max) {
                throw new BusinessError("too-many-requests", 429);
            }
            d.addLast(now);
        }
    }
}
