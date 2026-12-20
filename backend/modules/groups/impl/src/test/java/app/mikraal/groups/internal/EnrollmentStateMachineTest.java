package app.mikraal.groups.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.errors.BusinessError;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** Package 04: every transition of the enrollment application, allowed and not allowed. */
class EnrollmentStateMachineTest {

    static final List<String> STATES = List.of("draft", "submitted", "waitlisted", "admitted", "rejected", "withdrawn");

    static final Set<String> ALLOWED = Set.of(
            "draft>submitted", "draft>waitlisted", "draft>withdrawn",
            "submitted>waitlisted", "submitted>admitted", "submitted>rejected", "submitted>withdrawn",
            "waitlisted>admitted", "waitlisted>rejected", "waitlisted>withdrawn");

    @Test
    void exactly_the_documented_transitions_are_allowed() {
        for (String from : STATES) {
            for (String to : STATES) {
                assertThat(EnrollmentStateMachine.allowed(from, to)).as(from + " → " + to)
                        .isEqualTo(ALLOWED.contains(from + ">" + to));
            }
        }
    }

    @Test
    void decided_states_are_final() {
        for (String s : EnrollmentStateMachine.FINAL_STATES) {
            assertThat(EnrollmentStateMachine.TRANSITIONS.get(s)).as(s).isEmpty();
        }
        assertThat(EnrollmentStateMachine.FINAL_STATES).containsExactlyInAnyOrder("admitted", "rejected", "withdrawn");
    }

    @Test
    void a_transition_not_allowed_is_a_409_with_the_current_status() {
        assertThatThrownBy(() -> EnrollmentStateMachine.check("admitted", "rejected"))
                .isInstanceOfSatisfying(BusinessError.class, e -> {
                    assertThat(e.code()).isEqualTo("transition-not-allowed");
                    assertThat(e.status()).isEqualTo(409);
                    assertThat(e.details()).containsEntry("enrollmentStatus", "admitted");
                });
        assertThatThrownBy(() -> EnrollmentStateMachine.check("unknown", "submitted")).isInstanceOf(BusinessError.class);
    }
}
