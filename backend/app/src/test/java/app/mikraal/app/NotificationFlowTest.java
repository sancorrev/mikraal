package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.activities.api.NotificationQueue;
import app.mikraal.app.testing.SyntheticGroupTest;
import app.mikraal.app.testing.SyntheticGroups;
import app.mikraal.app.testing.SyntheticGroups.Adult;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.app.testing.TestSetup;
import app.mikraal.platform.clock.AdjustableClock;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.TestDatabase;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/** Package 11. What the tests about what the app tells share: made-up groups, phones and the queue, with the clock at noon. */
abstract class NotificationFlowTest extends SyntheticGroupTest {

    @Autowired
    NotificationQueue queue;
    @Autowired
    TestSetup.RecordingEmail emails;
    @Autowired
    TestSetup.RecordingPush pushes;

    final List<Group> created = new ArrayList<>();

    @BeforeEach
    void noon() {
        goTo(today(MADRID), MADRID);
    }

    @AfterEach
    void forget() throws Exception {
        ((AdjustableClock) clock).reset();
        pushes.failing.clear();
        emails.failing.clear();
        SyntheticGroups.remove(created);
    }

    Group group(int families) throws Exception {
        return group(families, today(MADRID).plusDays(10), MADRID);
    }

    Group group(int families, LocalDate start, ZoneId zone) throws Exception {
        Group g = SyntheticGroups.create(permissions, 1, families, start, zone).get(0);
        created.add(g);
        return g;
    }

    String mother(Group g, int i) throws Exception {
        return session(g.families().get(i).mother(), g.id());
    }

    String email(Group g, int i) {
        return g.families().get(i).mother().email();
    }

    /** Registers a phone and returns its endpoint. */
    String phone(String session) throws Exception {
        String endpoint = app.mikraal.platform.testing.FakeBrowser.SERVICE + UUID.randomUUID();
        assertThat(app("PUT", "/v1/family/devices/" + Ids.newId(), session,
                app.mikraal.platform.testing.FakeBrowser.registration(endpoint))
                .statusCode()).isEqualTo(204);
        return endpoint;
    }

    void later(Duration d) {
        ((AdjustableClock) clock).set(clock.instant().plus(d));
    }

    void events() {
        while (dispatcher.dispatch() > 0) {
            // Until none is left.
        }
    }

    void send() {
        while (queue.deliver() > 0) {
            // Until nothing is due.
        }
    }

    /** The events are handled, the grouping minutes go by and what is due leaves. */
    void flow() {
        events();
        later(Duration.ofMinutes(4));
        send();
    }

    /** As the superuser: it sees every group. */
    static List<String> all(String sql) throws Exception {
        try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement s = c.createStatement()) {
            List<String> r = new ArrayList<>();
            if (s.execute(sql)) {
                try (ResultSet rs = s.getResultSet()) {
                    while (rs.next()) {
                        r.add(rs.getString(1));
                    }
                }
            }
            return r;
        }
    }

    static List<String> outcomes(Adult who, String kind) throws Exception {
        return all("select distinct coalesce(d.outcome, d.status) from activities.notification n join activities.notification_delivery d"
                + " on d.notification_id = n.id where n.account_id = '" + who.account() + "' and n.kind = '" + kind + "'");
    }

    static String kinds(Adult who) throws Exception {
        return String.join(",", all("select kind from activities.notification where account_id = '" + who.account() + "' order by kind"));
    }

    /** The family sends a made-up health record. */
    UUID sendHealth(String token, UUID member) throws Exception {
        JsonNode d = ok(app("GET", "/v1/family/children/" + member + "/health", token, null)).path("declaration");
        UUID id = Ids.newId();
        ok(app("POST", "/v1/family/children/" + member + "/health/change-requests", token, "{\"id\":\"" + id + "\",\"content\":"
                + "{\"allergies\":{\"answer\":\"yes\",\"items\":[{\"what\":\"Alergia-inventada\"}]},\"medication\":{\"answer\":\"yes\",\"items\":[{\"name\":\"Jarabe inventado\",\"dose\":\"5 ml\",\"schedule\":\"Noche\",\"carriesIt\":true}]},"
                + "\"diet\":{\"answer\":\"no\"},\"conditions\":{\"answer\":\"no\"},\"observations\":{\"answer\":\"no\"},"
                + "\"emergencyContacts\":[{\"name\":\"Contacto inventado\",\"phone\":\"600000001\",\"relationship\":\"abuela\"}]},"
                + "\"declaration\":{\"version\":\"" + d.path("version").asString() + "\",\"language\":\"" + d.path("language").asString()
                + "\",\"wording\":\"" + d.path("wording").asString() + "\",\"sha256\":\"" + d.path("sha256").asString() + "\"}}"));
        return id;
    }
}
