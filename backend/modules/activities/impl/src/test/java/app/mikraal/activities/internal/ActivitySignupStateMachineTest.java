package app.mikraal.activities.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.errors.BusinessError;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

class ActivitySignupStateMachineTest {

    static final List<String> STATUSES = List.of("accepted", "waiting", "place-offered", "authorization-pending", "cancelled", "expired",
            "declined");
    /** Written apart from the code: from each status, where it can go. */
    static final Map<String, Set<String>> EXPECTED = Map.of("accepted", Set.of("cancelled"), "waiting", Set.of("place-offered", "cancelled"),
            "place-offered", Set.of("accepted", "expired", "cancelled"), "authorization-pending", Set.of("accepted", "declined", "cancelled"),
            "cancelled", Set.of(), "expired", Set.of(), "declined", Set.of());

    @Test
    void every_transition_that_is_not_in_the_table_is_rejected() {
        for (String from : STATUSES) {
            for (String to : STATUSES) {
                if (EXPECTED.get(from).contains(to)) {
                    assertThatCode(() -> ActivitySignupStateMachine.check(from, to)).as(from + " → " + to).doesNotThrowAnyException();
                } else {
                    assertThatThrownBy(() -> ActivitySignupStateMachine.check(from, to)).as(from + " → " + to)
                            .isInstanceOfSatisfying(BusinessError.class, e -> assertThat(e.code()).isEqualTo("activity-signup-not-open"));
                }
            }
        }
    }

    @Test
    void it_starts_signed_waiting_or_pending_of_the_family() {
        assertThat(STATUSES.stream().filter(s -> ActivitySignupStateMachine.allowed(null, s)))
                .containsExactly("accepted", "waiting", "authorization-pending");
    }

    @Test
    void those_that_take_a_place_and_those_that_are_over() {
        assertThat(STATUSES.stream().filter(ActivitySignupStateMachine::takesPlace))
                .containsExactly("accepted", "place-offered", "authorization-pending");
        assertThat(STATUSES.stream().filter(s -> !ActivitySignupStateMachine.live(s))).containsExactly("cancelled", "expired", "declined");
    }
}
