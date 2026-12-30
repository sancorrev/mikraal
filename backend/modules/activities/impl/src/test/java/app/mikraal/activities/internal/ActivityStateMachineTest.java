package app.mikraal.activities.internal;

import static app.mikraal.activities.api.Activities.CANCELLED;
import static app.mikraal.activities.api.Activities.DRAFT;
import static app.mikraal.activities.api.Activities.PUBLISHED;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.errors.BusinessError;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class ActivityStateMachineTest {

    @Test
    void every_pair_is_allowed_or_refused_as_designed() {
        Set<String> allowed = Set.of("draft>published", "draft>cancelled", "published>cancelled");
        List<String> all = List.of(DRAFT, PUBLISHED, CANCELLED);
        for (String from : all) {
            for (String to : all) {
                assertThat(ActivityStateMachine.allowed(from, to)).as(from + ">" + to).isEqualTo(allowed.contains(from + ">" + to));
            }
            assertThatThrownBy(() -> ActivityStateMachine.check(CANCELLED, from)).isInstanceOf(BusinessError.class);
        }
        assertThatThrownBy(() -> ActivityStateMachine.check(PUBLISHED, DRAFT)).isInstanceOf(IllegalStateException.class);
    }
}
