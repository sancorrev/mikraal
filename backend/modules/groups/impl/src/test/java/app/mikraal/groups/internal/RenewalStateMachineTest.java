package app.mikraal.groups.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.groups.api.Renewals;
import app.mikraal.platform.errors.BusinessError;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class RenewalStateMachineTest {

    @Test
    void every_transition_of_the_package_is_allowed_and_no_other() {
        assertThat(RenewalStateMachine.allowed(Renewals.PENDING, Renewals.IN_PROGRESS)).isTrue();
        assertThat(RenewalStateMachine.allowed(Renewals.PENDING, Renewals.NOT_CONTINUING)).isTrue();
        assertThat(RenewalStateMachine.allowed(Renewals.IN_PROGRESS, Renewals.COMPLETED)).isTrue();
        assertThat(RenewalStateMachine.allowed(Renewals.IN_PROGRESS, Renewals.NOT_CONTINUING)).isTrue();
        // Not continuing is reversible (until the withdrawal is handled, part 3).
        assertThat(RenewalStateMachine.allowed(Renewals.NOT_CONTINUING, Renewals.IN_PROGRESS)).isTrue();
        // Completing needs to have started; not continuing cannot be completed; completed is final.
        assertThat(RenewalStateMachine.allowed(Renewals.PENDING, Renewals.COMPLETED)).isFalse();
        assertThat(RenewalStateMachine.allowed(Renewals.NOT_CONTINUING, Renewals.COMPLETED)).isFalse();
        for (String to : List.of(Renewals.PENDING, Renewals.IN_PROGRESS, Renewals.NOT_CONTINUING, Renewals.COMPLETED)) {
            assertThat(RenewalStateMachine.allowed(Renewals.COMPLETED, to)).isFalse();
            assertThat(RenewalStateMachine.allowed(to, Renewals.PENDING)).isFalse();
        }
    }

    @Test
    void a_completed_renewal_answers_with_a_stable_code() {
        UUID m = UUID.randomUUID();
        assertThatThrownBy(() -> RenewalStateMachine.check(Renewals.COMPLETED, Renewals.IN_PROGRESS, m))
                .isInstanceOfSatisfying(BusinessError.class, e -> assertThat(e.code()).isEqualTo("renewal-already-completed"));
    }

    @Test
    void the_decision_sets_the_status_and_the_other_steps_start_it() {
        assertThat(RenewalStateMachine.afterStep(Renewals.PENDING, Renewals.DATA, Renewals.UNCHANGED)).isEqualTo(Renewals.IN_PROGRESS);
        assertThat(RenewalStateMachine.afterStep(Renewals.PENDING, Renewals.DECISION, Renewals.NOT_CONTINUING_ANSWER))
                .isEqualTo(Renewals.NOT_CONTINUING);
        assertThat(RenewalStateMachine.afterStep(Renewals.NOT_CONTINUING, Renewals.DECISION, Renewals.CONTINUES))
                .isEqualTo(Renewals.IN_PROGRESS);
        assertThat(RenewalStateMachine.afterStep(Renewals.NOT_CONTINUING, Renewals.DATA, Renewals.UNCHANGED))
                .isEqualTo(Renewals.NOT_CONTINUING);
    }

    @Test
    void documents_can_be_left_for_later_and_the_rest_is_needed() {
        assertThat(RenewalStateMachine.missing(Renewals.CONTINUES, true, true, true)).isEmpty();
        assertThat(RenewalStateMachine.missing(null, false, false, false))
                .containsExactly(Renewals.DECISION, Renewals.DATA, Renewals.HEALTH, Renewals.CONSENTS);
        assertThat(RenewalStateMachine.missing(Renewals.NOT_CONTINUING_ANSWER, true, true, true)).containsExactly(Renewals.DECISION);
    }

    @Test
    void the_current_step_is_the_first_one_not_done() {
        assertThat(RenewalStateMachine.currentStep(false, false, false, false, false)).isEqualTo(Renewals.DECISION);
        assertThat(RenewalStateMachine.currentStep(true, true, false, false, false)).isEqualTo(Renewals.HEALTH);
        assertThat(RenewalStateMachine.currentStep(true, true, true, false, true)).isEqualTo(Renewals.DOCUMENTS);
        assertThat(RenewalStateMachine.currentStep(true, true, true, true, true)).isEqualTo(Renewals.SUMMARY);
    }
}
