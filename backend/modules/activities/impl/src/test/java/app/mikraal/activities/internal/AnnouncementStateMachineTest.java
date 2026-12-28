package app.mikraal.activities.internal;

import static app.mikraal.activities.api.Announcements.DRAFT;
import static app.mikraal.activities.api.Announcements.PUBLISHED;
import static app.mikraal.activities.api.Announcements.SCHEDULED;
import static app.mikraal.activities.api.Announcements.WITHDRAWN;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.errors.BusinessError;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class AnnouncementStateMachineTest {

    @Test
    void every_pair_is_allowed_or_refused_as_designed() {
        Set<String> allowed = Set.of("draft>scheduled", "draft>published", "draft>withdrawn", "scheduled>scheduled", "scheduled>published",
                "scheduled>withdrawn", "published>withdrawn");
        List<String> all = List.of(DRAFT, SCHEDULED, PUBLISHED, WITHDRAWN);
        for (String from : all) {
            for (String to : all) {
                assertThat(AnnouncementStateMachine.allowed(from, to)).as(from + ">" + to).isEqualTo(allowed.contains(from + ">" + to));
            }
            assertThatThrownBy(() -> AnnouncementStateMachine.check(WITHDRAWN, from)).isInstanceOf(BusinessError.class);
        }
        assertThatThrownBy(() -> AnnouncementStateMachine.check(PUBLISHED, DRAFT)).isInstanceOf(IllegalStateException.class);
    }
}
