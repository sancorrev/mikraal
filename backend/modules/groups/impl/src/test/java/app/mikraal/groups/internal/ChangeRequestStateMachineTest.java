package app.mikraal.groups.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.errors.BusinessError;
import org.junit.jupiter.api.Test;

/** Package 05: transitions of a change request. */
class ChangeRequestStateMachineTest {

    @Test
    void a_submitted_request_can_be_resolved_or_withdrawn_once() {
        for (String to : new String[] {"approved", "adjusted", "rejected", "withdrawn"}) {
            assertThat(ChangeRequestStateMachine.allowed("submitted", to)).isTrue();
        }
        assertThat(ChangeRequestStateMachine.allowed("submitted", "submitted")).isFalse();
    }

    @Test
    void every_other_state_is_final_and_says_which_it_is() {
        for (String from : new String[] {"approved", "adjusted", "rejected", "withdrawn"}) {
            for (String to : ChangeRequestStateMachine.TRANSITIONS.keySet()) {
                assertThat(ChangeRequestStateMachine.allowed(from, to)).isFalse();
            }
        }
        assertThatThrownBy(() -> ChangeRequestStateMachine.check("approved", "rejected"))
                .isInstanceOfSatisfying(BusinessError.class, e -> {
                    assertThat(e.code()).isEqualTo("change-request-already-resolved");
                    assertThat(e.status()).isEqualTo(409);
                    assertThat(e.details()).containsEntry("changeRequestStatus", "approved");
                });
    }
}
