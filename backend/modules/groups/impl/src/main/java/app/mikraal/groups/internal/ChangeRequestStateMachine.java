package app.mikraal.groups.internal;

import app.mikraal.platform.errors.BusinessError;
import java.util.Map;
import java.util.Set;

/**
 * Package 05. States of a change request and their transitions. Any other is rejected on the server.
 * <pre>
 * submitted → approved | adjusted | rejected | withdrawn
 * </pre>
 * Every state but {@code submitted} is final. Sending a new request for the same document withdraws the open one.
 */
final class ChangeRequestStateMachine {

    static final String SUBMITTED = "submitted";
    static final String APPROVED = "approved";
    static final String ADJUSTED = "adjusted";
    static final String REJECTED = "rejected";
    static final String WITHDRAWN = "withdrawn";

    static final Map<String, Set<String>> TRANSITIONS = Map.of(
            SUBMITTED, Set.of(APPROVED, ADJUSTED, REJECTED, WITHDRAWN),
            APPROVED, Set.of(),
            ADJUSTED, Set.of(),
            REJECTED, Set.of(),
            WITHDRAWN, Set.of());

    private ChangeRequestStateMachine() {
    }

    static boolean allowed(String from, String to) {
        return TRANSITIONS.getOrDefault(from, Set.of()).contains(to);
    }

    /** Someone else already resolved or withdrew it: only the first one counts. */
    static void check(String from, String to) {
        if (!allowed(from, to)) {
            throw new BusinessError("change-request-already-resolved", 409, Map.of("changeRequestStatus", from));
        }
    }
}
