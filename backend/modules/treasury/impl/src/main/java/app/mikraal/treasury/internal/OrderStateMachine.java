package app.mikraal.treasury.internal;

import static app.mikraal.treasury.api.OrderForms.CANCELLED;
import static app.mikraal.treasury.api.OrderForms.DELIVERED;
import static app.mikraal.treasury.api.OrderForms.PLACED;

import app.mikraal.platform.errors.BusinessError;
import java.util.Map;
import java.util.Set;

/** Package 15. How an order goes. One handed over by mistake goes back; a cancelled one does not: another one is placed. */
final class OrderStateMachine {

    private static final Map<String, Set<String>> TRANSITIONS = Map.of(
            PLACED, Set.of(DELIVERED, CANCELLED),
            DELIVERED, Set.of(PLACED),
            CANCELLED, Set.of());

    private OrderStateMachine() {
    }

    static void check(String from, String to) {
        if (!TRANSITIONS.get(from).contains(to)) {
            throw notEditable(from);
        }
    }

    static BusinessError notEditable(String status) {
        return new BusinessError("order-not-editable", 409, Map.of("orderStatus", status));
    }
}
