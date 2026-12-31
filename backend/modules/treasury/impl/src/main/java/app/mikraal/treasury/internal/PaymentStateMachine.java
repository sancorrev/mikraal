package app.mikraal.treasury.internal;

import static app.mikraal.treasury.api.Payments.CANCELLED;
import static app.mikraal.treasury.api.Payments.IN_REVIEW;
import static app.mikraal.treasury.api.Payments.PAID;
import static app.mikraal.treasury.api.Payments.PENDING;
import static app.mikraal.treasury.api.Payments.REJECTED;

import app.mikraal.platform.errors.BusinessError;
import java.util.Map;
import java.util.Set;

/**
 * Package 13. States of a payment and their transitions. Any other is rejected on the server.
 * <pre>
 * pending → in-review | cancelled
 * in-review → paid | rejected | pending
 * rejected → in-review | cancelled
 * </pre>
 * That it is overdue is not a state: it follows from its day. A proof that was sent always gets its answer, so what is in
 * review is not cancelled: it is rejected first. It goes back to pending if it was paid along with the one that is rejected, which is
 * the one that needs another proof.
 */
final class PaymentStateMachine {

    static final Map<String, Set<String>> TRANSITIONS = Map.of(
            PENDING, Set.of(IN_REVIEW, CANCELLED),
            IN_REVIEW, Set.of(PAID, REJECTED, PENDING),
            REJECTED, Set.of(IN_REVIEW, CANCELLED),
            PAID, Set.of(),
            CANCELLED, Set.of());

    private PaymentStateMachine() {
    }

    static boolean allowed(String from, String to) {
        return from == null ? PENDING.equals(to) : TRANSITIONS.getOrDefault(from, Set.of()).contains(to);
    }

    /** Whether it waits for the family. */
    static boolean toPay(String status) {
        return PENDING.equals(status) || REJECTED.equals(status);
    }

    static void check(String from, String to) {
        if (!allowed(from, to)) {
            throw notOpen(from);
        }
    }

    static BusinessError notOpen(String status) {
        return new BusinessError("payment-not-open", 409, Map.of("paymentStatus", String.valueOf(status)));
    }
}
