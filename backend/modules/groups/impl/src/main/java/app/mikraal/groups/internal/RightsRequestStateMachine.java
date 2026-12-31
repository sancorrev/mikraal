package app.mikraal.groups.internal;

import static app.mikraal.groups.api.RightsRequests.ACCEPTED;
import static app.mikraal.groups.api.RightsRequests.CANCELLED;
import static app.mikraal.groups.api.RightsRequests.COMPLETED;
import static app.mikraal.groups.api.RightsRequests.REJECTED;
import static app.mikraal.groups.api.RightsRequests.SUBMITTED;

import java.util.Map;
import java.util.Set;

import app.mikraal.platform.errors.BusinessError;

/** Package 14. {@code submitted} to {@code accepted}, {@code rejected} or {@code cancelled}; {@code accepted} to {@code completed}. */
final class RightsRequestStateMachine {

    static final Map<String, Set<String>> TRANSITIONS = Map.of(SUBMITTED, Set.of(ACCEPTED, REJECTED, CANCELLED), ACCEPTED, Set.of(COMPLETED),
            REJECTED, Set.of(), CANCELLED, Set.of(), COMPLETED, Set.of());

    private RightsRequestStateMachine() {
    }

    static void check(String from, String to) {
        if (!TRANSITIONS.getOrDefault(from, Set.of()).contains(to)) {
            throw new BusinessError("rights-request-closed", 409, Map.of("requestStatus", from));
        }
    }
}
