package app.mikraal.groups.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Set;

import app.mikraal.groups.api.RightsRequests;
import app.mikraal.platform.errors.BusinessError;
import org.junit.jupiter.api.Test;

class RightsRequestStateMachineTest {

    static final List<String> ALL = List.of(RightsRequests.SUBMITTED, RightsRequests.ACCEPTED, RightsRequests.REJECTED, RightsRequests.CANCELLED,
            RightsRequests.COMPLETED);

    @Test
    void only_these_transitions_exist() {
        Set<String> allowed = Set.of("submitted accepted", "submitted rejected", "submitted cancelled", "accepted completed");
        for (String from : ALL) {
            for (String to : ALL) {
                if (allowed.contains(from + " " + to)) {
                    assertThatCode(() -> RightsRequestStateMachine.check(from, to)).doesNotThrowAnyException();
                } else {
                    assertThatThrownBy(() -> RightsRequestStateMachine.check(from, to)).as(from + " " + to)
                            .isInstanceOfSatisfying(BusinessError.class, e -> assertThat(e.code()).isEqualTo("rights-request-closed"));
                }
            }
        }
    }
}
