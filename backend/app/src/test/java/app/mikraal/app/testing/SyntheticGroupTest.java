package app.mikraal.app.testing;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.access.api.Permissions;
import app.mikraal.app.testing.SyntheticGroups.Adult;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.clock.AdjustableClock;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.Dispatcher;
import app.mikraal.platform.testing.TestDatabase;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** What the tests over {@link SyntheticGroups} share: sessions, the family's renewal and looking at the tables. */
public abstract class SyntheticGroupTest extends IntegrationTest {

    protected static final JsonMapper JSON = JsonMapper.builder().build();
    protected static final ZoneId MADRID = ZoneId.of("Europe/Madrid");

    @Autowired
    protected Clock clock;
    @Autowired
    protected Permissions permissions;
    @Autowired
    protected Dispatcher dispatcher;

    protected static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    protected static JsonNode ok(HttpResponse<String> r) {
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    /** Moves the backend's clock to that day at noon in the group's time zone. */
    protected void goTo(LocalDate day, ZoneId zone) {
        goTo(day, zone, 12, 0);
    }

    protected void goTo(LocalDate day, ZoneId zone, int hour, int minute) {
        ((AdjustableClock) clock).set(day.atTime(hour, minute).atZone(zone).toInstant());
    }

    protected LocalDate today(ZoneId zone) {
        return LocalDate.ofInstant(clock.instant(), zone);
    }

    protected String session(Adult a, UUID group) throws Exception {
        String token = Tokens.withSecondFactor(a.subject(), sid());
        ok(submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + group + "\"}"));
        return token;
    }

    protected String seeded(String key, String group) throws Exception {
        String token = Tokens.withSecondFactor(SeedData.subject(key), sid());
        ok(submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + SeedData.group(group) + "\"}"));
        return token;
    }

    protected HttpResponse<String> app(String method, String path, String token, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .method(method, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json))
                .header("Content-Type", "application/json").header("Mikraal-App", "android/1.0.0");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    protected void openRenewal(Group g) throws Exception {
        ok(submit("POST", "/v1/kraal/rounds/" + g.planned() + "/open-renewal", session(g.coordinator(), g.id()),
                "{\"acceptOverCapacity\":true}"));
    }

    // --- The family's renewal ---

    protected JsonNode renewal(String token) throws Exception {
        return ok(app("GET", "/v1/family/renewal", token, null)).path("renewal");
    }

    protected static JsonNode member(JsonNode renewal, UUID id) {
        for (JsonNode m : renewal.path("members")) {
            if (m.path("member").path("id").asString().equals(id.toString())) {
                return m;
            }
        }
        throw new AssertionError("Not in the renewal: " + id + " " + renewal);
    }

    protected static String stepBody(long version, String step, String answer) {
        return "{\"version\":" + version + ",\"step\":\"" + step + "\",\"answer\":\"" + answer + "\"}";
    }

    protected HttpResponse<String> step(String token, UUID member, String step, String answer) throws Exception {
        long version = member(renewal(token), member).path("version").asLong();
        return app("PUT", "/v1/family/renewal/members/" + member, token, stepBody(version, step, answer));
    }

    /** The body that signs every consent shown for the member (yes to the yes-no ones). */
    protected static String signatures(JsonNode renewal, JsonNode member) {
        List<String> items = new ArrayList<>();
        for (JsonNode c : member.path("consents")) {
            for (JsonNode t : renewal.path("texts")) {
                if (t.path("versionId").asString().equals(c.path("versionId").asString())
                        && t.path("wording").asString().equals(c.path("wording").asString())) {
                    items.add("{\"id\":\"" + Ids.newId() + "\",\"versionId\":\"" + t.path("versionId").asString() + "\",\"language\":\""
                            + t.path("language").asString() + "\",\"wording\":\"" + t.path("wording").asString() + "\",\"sha256\":\""
                            + t.path("sha256").asString() + "\""
                            + ("yes-no".equals(c.path("answerKind").asString()) ? ",\"answer\":\"yes\"" : "") + "}");
                }
            }
        }
        return String.join(",", items);
    }

    protected void allSteps(String token, UUID member) throws Exception {
        ok(step(token, member, "decision", "continues"));
        ok(step(token, member, "data", "unchanged"));
        ok(app("GET", "/v1/family/children/" + member + "/health", token, null));
        ok(step(token, member, "health", "unchanged"));
        JsonNode r = renewal(token);
        JsonNode m = member(r, member);
        assertThat(m.path("consents")).as("consents of the synthetic group").isNotEmpty();
        ok(app("PUT", "/v1/family/renewal/members/" + member, token, "{\"version\":" + m.path("version").asLong()
                + ",\"step\":\"consents\",\"signatures\":[" + signatures(r, m) + "]}"));
    }

    protected HttpResponse<String> complete(String token, UUID member) throws Exception {
        return app("POST", "/v1/family/renewal/members/" + member + "/complete", token, null);
    }

    // --- The database ---

    protected String sql(UUID group, String sql) throws Exception {
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "groups_owner", "groups_owner");
             Statement s = c.createStatement()) {
            s.execute("select set_config('app.tenant_id', '" + group + "', false)");
            if (!s.execute(sql)) {
                return String.valueOf(s.getUpdateCount());
            }
            try (ResultSet rs = s.getResultSet()) {
                return rs.next() ? rs.getString(1) : null;
            }
        }
    }

    protected String events(UUID group, String type, UUID member) throws Exception {
        return sql(group, "select count(*) from groups.outbox where type = '" + type + "'"
                + (member == null ? "" : " and envelope->'data'->>'memberId' = '" + member + "'"));
    }
}
