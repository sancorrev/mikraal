package app.mikraal.groups.internal;

import app.mikraal.groups.api.Renewals;
import app.mikraal.platform.errors.BusinessError;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Package 10. States of a member's renewal in a round and their transitions. Any other is rejected on the server.
 * <pre>
 * pending → in_progress → completed
 *    └─────────┴→ not_continuing → in_progress   (reversible until the withdrawal is handled, package 10 part 3)
 * </pre>
 * {@code pending} is the absence of a row. {@code completed} is final.
 */
final class RenewalStateMachine {

    static final Map<String, Set<String>> TRANSITIONS = Map.of(
            Renewals.PENDING, Set.of(Renewals.IN_PROGRESS, Renewals.NOT_CONTINUING),
            Renewals.IN_PROGRESS, Set.of(Renewals.IN_PROGRESS, Renewals.COMPLETED, Renewals.NOT_CONTINUING),
            Renewals.NOT_CONTINUING, Set.of(Renewals.NOT_CONTINUING, Renewals.IN_PROGRESS),
            Renewals.COMPLETED, Set.of());

    private RenewalStateMachine() {
    }

    static boolean allowed(String from, String to) {
        return TRANSITIONS.getOrDefault(from, Set.of()).contains(to);
    }

    static void check(String from, String to, java.util.UUID member) {
        if (!allowed(from, to)) {
            if (Renewals.COMPLETED.equals(from)) {
                throw new BusinessError("renewal-already-completed", 409, Map.of("memberId", member.toString()));
            }
            throw new IllegalStateException("Transition not allowed: " + from + " -> " + to);
        }
    }

    /** The status after saving a step: the decision decides; any other step keeps it, starting it if pending. */
    static String afterStep(String from, String step, String answer) {
        if (Renewals.DECISION.equals(step)) {
            return Renewals.NOT_CONTINUING_ANSWER.equals(answer) ? Renewals.NOT_CONTINUING : Renewals.IN_PROGRESS;
        }
        return Renewals.PENDING.equals(from) ? Renewals.IN_PROGRESS : from;
    }

    /**
     * What is left before completing: the decision «continues», the data and the health record confirmed and the
     * mandatory consents answered. Documents can be left for later.
     */
    static List<String> missing(String decision, boolean data, boolean health, boolean consents) {
        List<String> r = new java.util.ArrayList<>();
        if (!Renewals.CONTINUES.equals(decision)) {
            r.add(Renewals.DECISION);
        }
        if (!data) {
            r.add(Renewals.DATA);
        }
        if (!health) {
            r.add(Renewals.HEALTH);
        }
        if (!consents) {
            r.add(Renewals.CONSENTS);
        }
        return r;
    }

    /** The step to go back to: the first one not done, in the app's order; summary when all are done. */
    static String currentStep(boolean decision, boolean data, boolean health, boolean documents, boolean consents) {
        boolean[] done = {decision, data, health, documents, consents};
        for (int i = 0; i < done.length; i++) {
            if (!done[i]) {
                return Renewals.STEPS.get(i);
            }
        }
        return Renewals.SUMMARY;
    }
}
