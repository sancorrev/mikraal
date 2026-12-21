package app.mikraal.groups.internal;

import app.mikraal.platform.errors.BusinessError;
import java.util.Map;
import java.util.Set;

/**
 * Package 04. States of an enrollment application and their transitions. Any other is rejected on the server.
 * <pre>
 * draft → submitted → admitted
 *    ├→ waitlisted (on submit, with no section covering the age)
 *    └→ withdrawn (a draft the family no longer wants, S48)
 * submitted → waitlisted | rejected | withdrawn
 * waitlisted → admitted | rejected | withdrawn
 * </pre>
 * {@code admitted}, {@code rejected} and {@code withdrawn} are final.
 */
final class EnrollmentStateMachine {

    static final Map<String, Set<String>> TRANSITIONS = Map.of(
            "draft", Set.of("submitted", "waitlisted", "withdrawn"),
            "submitted", Set.of("waitlisted", "admitted", "rejected", "withdrawn"),
            "waitlisted", Set.of("admitted", "rejected", "withdrawn"),
            "admitted", Set.of(),
            "rejected", Set.of(),
            "withdrawn", Set.of());

    static final Set<String> FINAL_STATES = java.util.Collections.unmodifiableSet(new java.util.HashSet<>(java.util.List.of("admitted", "rejected", "withdrawn")));

    private EnrollmentStateMachine() {
    }

    static boolean allowed(String from, String to) {
        return TRANSITIONS.getOrDefault(from, Set.of()).contains(to);
    }

    static void check(String from, String to) {
        if (!allowed(from, to)) {
            throw new BusinessError("transition-not-allowed", 409, Map.of("enrollmentStatus", from));
        }
    }
}
