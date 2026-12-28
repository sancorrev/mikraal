package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SyntheticGroupTest;
import app.mikraal.app.testing.SyntheticGroups;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.db.ModuleDb;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.metrics.IMetricsTracker;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;

/**
 * Package 09. The home is slow because of the times it waits for a connection (28 Dec 2026), so they are counted, in a new
 * group of its own: what other tests leave in the seeded ones would add more.
 */
class FamilyHomeConnectionsTest extends SyntheticGroupTest {

    @Autowired
    @Qualifier("groupsDb")
    ModuleDb groupsDb;

    @Test
    void what_the_areas_look_at_first_takes_a_single_connection_of_groups() throws Exception {
        List<Group> groups = SyntheticGroups.create(permissions, 1, 1, LocalDate.now(MADRID).plusDays(30), MADRID);
        try {
            Group g = groups.get(0);
            String mother = session(g.families().get(0).mother(), g.id());
            AtomicInteger connections = new AtomicInteger();
            ((HikariDataSource) groupsDb.dataSource()).setMetricsTrackerFactory((pool, stats) -> new IMetricsTracker() {
                @Override
                public void recordConnectionAcquiredNanos(long nanos) {
                    connections.incrementAndGet();
                }
            });
            assertThat(ok(app("GET", "/v1/family/home", mother, null)).path("complete").asBoolean()).isTrue();
            assertThat(connections).as("all the first reads, and the documents").hasValue(2);

            openRenewal(g);
            connections.set(0);
            assertThat(ok(app("GET", "/v1/family/home", mother, null)).path("complete").asBoolean()).isTrue();
            assertThat(connections).as("and the renewal, now that there is one").hasValue(3);
        } finally {
            SyntheticGroups.remove(groups);
        }
    }
}
