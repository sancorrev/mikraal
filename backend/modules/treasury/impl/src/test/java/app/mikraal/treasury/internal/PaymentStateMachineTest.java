package app.mikraal.treasury.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.errors.BusinessError;
import java.util.Set;
import org.junit.jupiter.api.Test;

class PaymentStateMachineTest {

    @Test
    void only_these_transitions_exist() {
        Set<String> yes = Set.of("null>pending", "pending>in-review", "pending>cancelled", "in-review>paid", "in-review>rejected",
                "in-review>pending", "rejected>in-review", "rejected>cancelled",
                // Only by hand, and undoing it (package 17).
                "pending>paid", "rejected>paid", "paid>pending", "paid>rejected");
        Set<String> all = PaymentStateMachine.TRANSITIONS.keySet();
        for (String to : all) {
            assertThat(PaymentStateMachine.allowed(null, to)).as("null>" + to).isEqualTo(yes.contains("null>" + to));
            for (String from : all) {
                assertThat(PaymentStateMachine.allowed(from, to)).as(from + ">" + to).isEqualTo(yes.contains(from + ">" + to));
            }
        }
        assertThatThrownBy(() -> PaymentStateMachine.check("paid", "cancelled")).isInstanceOf(BusinessError.class)
                .satisfies(e -> assertThat(((BusinessError) e).code()).isEqualTo("payment-not-open"));
    }
}
