package app.mikraal.activities.internal;

import static app.mikraal.activities.api.ActivitySignups.ACCEPTED;
import static app.mikraal.activities.api.ActivitySignups.AUTHORIZATION_PENDING;
import static app.mikraal.activities.api.ActivitySignups.CANCELLED;
import static app.mikraal.activities.api.ActivitySignups.DECLINED;
import static app.mikraal.activities.api.ActivitySignups.EXPIRED;
import static app.mikraal.activities.api.ActivitySignups.PLACE_OFFERED;
import static app.mikraal.activities.api.ActivitySignups.WAITING;

import app.mikraal.platform.errors.BusinessError;
import java.util.Map;
import java.util.Set;

/**
 * Package 12. States of a signup and their transitions. Any other is rejected on the server.
 * <pre>
 * accepted → cancelled
 * waiting → place-offered | cancelled
 * place-offered → accepted | expired | cancelled
 * authorization-pending → accepted | declined | cancelled
 * </pre>
 * The last three are final: whoever wants to go again signs up again.
 */
final class ActivitySignupStateMachine {

    static final Map<String, Set<String>> TRANSITIONS = Map.of(
            ACCEPTED, Set.of(CANCELLED),
            WAITING, Set.of(PLACE_OFFERED, CANCELLED),
            PLACE_OFFERED, Set.of(ACCEPTED, EXPIRED, CANCELLED),
            AUTHORIZATION_PENDING, Set.of(ACCEPTED, DECLINED, CANCELLED),
            CANCELLED, Set.of(),
            EXPIRED, Set.of(),
            DECLINED, Set.of());
    /** How one starts: with its signature, on the waiting list or by the kraal on the spot. */
    static final Set<String> INITIAL = Set.of(ACCEPTED, WAITING, AUTHORIZATION_PENDING);

    private ActivitySignupStateMachine() {
    }

    static boolean allowed(String from, String to) {
        return from == null ? INITIAL.contains(to) : TRANSITIONS.getOrDefault(from, Set.of()).contains(to);
    }

    static boolean live(String status) {
        return !TRANSITIONS.get(status).isEmpty();
    }

    /** Whether it takes one of the activity's places. */
    static boolean takesPlace(String status) {
        return ACCEPTED.equals(status) || PLACE_OFFERED.equals(status) || AUTHORIZATION_PENDING.equals(status);
    }

    static void check(String from, String to) {
        if (!allowed(from, to)) {
            throw notOpen(from);
        }
    }

    static BusinessError notOpen(String status) {
        return new BusinessError("activity-signup-not-open", 409, Map.of("signupStatus", String.valueOf(status)));
    }
}
