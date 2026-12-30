package app.mikraal.activities.internal;

import static app.mikraal.activities.api.Activities.CANCELLED;
import static app.mikraal.activities.api.Activities.DRAFT;
import static app.mikraal.activities.api.Activities.PUBLISHED;

import app.mikraal.platform.errors.BusinessError;
import java.util.Map;
import java.util.Set;

/**
 * Package 12. States of an activity and their transitions. Any other is rejected on the server.
 * <pre>
 * draft → published | cancelled
 * published → cancelled
 * </pre>
 * {@code cancelled} is final: the families were told nobody goes.
 */
final class ActivityStateMachine {

    static final Map<String, Set<String>> TRANSITIONS = Map.of(
            DRAFT, Set.of(PUBLISHED, CANCELLED),
            PUBLISHED, Set.of(CANCELLED),
            CANCELLED, Set.of());

    private ActivityStateMachine() {
    }

    static boolean allowed(String from, String to) {
        return TRANSITIONS.getOrDefault(from, Set.of()).contains(to);
    }

    /** Publishing or cancelling again changes nothing and is answered before getting here. */
    static void check(String from, String to) {
        if (CANCELLED.equals(from)) {
            throw cancelled();
        }
        if (!allowed(from, to)) {
            throw new IllegalStateException("Activity transition not allowed: " + from + " to " + to);
        }
    }

    static BusinessError cancelled() {
        return new BusinessError("activity-cancelled", 409);
    }
}
