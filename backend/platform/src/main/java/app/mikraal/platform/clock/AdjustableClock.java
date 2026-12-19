package app.mikraal.platform.clock;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Clock that can be moved forward. Only created in the local profile, for the Bruno journeys that depend on
 * the date (turning 18, expiring, falling due). Production uses the system clock.
 */
public final class AdjustableClock extends Clock {

    private final Clock base;
    private final AtomicReference<Duration> skew = new AtomicReference<>(Duration.ZERO);

    public AdjustableClock(Clock base) {
        this.base = base;
    }

    public void set(Instant now) {
        skew.set(Duration.between(base.instant(), now));
    }

    public void reset() {
        skew.set(Duration.ZERO);
    }

    public Duration skew() {
        return skew.get();
    }

    @Override
    public ZoneId getZone() {
        return ZoneOffset.UTC;
    }

    @Override
    public Clock withZone(ZoneId zone) {
        throw new UnsupportedOperationException("Dates are stored in UTC");
    }

    @Override
    public Instant instant() {
        return base.instant().plus(skew.get());
    }
}
