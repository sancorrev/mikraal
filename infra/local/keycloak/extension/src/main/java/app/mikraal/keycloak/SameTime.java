package app.mikraal.keycloak;

import java.util.concurrent.TimeUnit;
import org.keycloak.models.KeycloakSession;

/**
 * Signing up answers after the same time whoever it is: creating an account takes longer than finding there is one, and that
 * would tell them apart.
 */
final class SameTime {

    private static final String START = "mikraal.sign-up.start";
    /** Several times what creating an account takes. */
    private static final long NANOS = TimeUnit.MILLISECONDS.toNanos(150);

    private SameTime() {
    }

    static void start(KeycloakSession session) {
        session.setAttribute(START, System.nanoTime());
    }

    static void waitUntilItIsOver(KeycloakSession session) {
        Long start = session.getAttribute(START, Long.class);
        if (start == null) {
            return;
        }
        try {
            TimeUnit.NANOSECONDS.sleep(NANOS - (System.nanoTime() - start));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
