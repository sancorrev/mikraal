package app.mikraal.platform.context;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;

import app.mikraal.platform.errors.BusinessError;

/** What cannot be undone asks whoever does it to have just identified themselves, not only to have a session open. */
public final class RecentSignIn {

    static final Duration RECENT = Duration.ofMinutes(10);

    private RecentSignIn() {
    }

    public static void require(Clock clock) {
        Instant at = CurrentContext.get().map(Context::signedInAt).orElse(null);
        if (at == null || at.isBefore(clock.instant().minus(RECENT))) {
            throw new BusinessError("sign-in-again-required", 403, Map.of("maxAgeSeconds", RECENT.toSeconds()));
        }
    }
}
