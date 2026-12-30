package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Tuple;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.id.Ids;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/** Package 12. What the tests about activities share: preparing and publishing them, and moving members and rights. */
abstract class ActivityFlowTest extends NotificationFlowTest {

    static final String FAMILY = "/v1/family/activities";
    static final String KRAAL = "/v1/kraal/activities";
    static final String PLACE = "Albergue inventado";

    String coordinator(Group g) throws Exception {
        return session(g.coordinator(), g.id());
    }

    static UUID id(JsonNode n) {
        return UUID.fromString(n.path("id").asString());
    }

    static String dates(LocalDate from, LocalDate to) {
        return "\"dates\":{\"startDate\":\"" + from + "\",\"startTime\":\"10:00\",\"endDate\":\"" + to + "\",\"endTime\":\"18:00\"}";
    }

    static String forAll() {
        return "\"allSections\":true";
    }

    static String forSection(UUID section) {
        return "\"allSections\":false,\"sectionIds\":[\"" + section + "\"]";
    }

    /** An outing that takes sign-ups. {@code conditions}: what goes inside {@code signUp}. */
    static String outing(String title, String forWhom, String dates, String conditions) {
        return "\"type\":\"outing\",\"title\":\"" + title + "\"," + forWhom + "," + dates + ",\"place\":\"" + PLACE + "\",\"signUp\":{"
                + conditions + "}";
    }

    HttpResponse<String> prepare(String token, String fields) throws Exception {
        return submit("POST", KRAAL, token, "{\"id\":\"" + Ids.newId() + "\"," + fields + "}");
    }

    HttpResponse<String> edit(String token, UUID id, long version, String fields) throws Exception {
        return submit("PUT", KRAAL + "/" + id, token, "{\"version\":" + version + "," + fields + "}");
    }

    /** The authorization with what is being written. {@code activity}: the one being edited, or null. */
    HttpResponse<String> preview(String token, UUID activity, String title, String dates, String place) throws Exception {
        return submit("POST", KRAAL + "/authorization-preview", token, "{" + (activity == null ? "" : "\"activityId\":\"" + activity + "\",")
                + "\"title\":\"" + title + "\"," + dates + ",\"place\":\"" + place + "\"}");
    }

    HttpResponse<String> publish(String token, JsonNode activity) throws Exception {
        return submit("POST", KRAAL + "/" + id(activity) + "/publish", token, "{\"version\":" + activity.path("version").asLong() + "}");
    }

    JsonNode published(Group g, String fields) throws Exception {
        String token = coordinator(g);
        return ok(publish(token, ok(prepare(token, fields))));
    }

    HttpResponse<String> cancel(String token, UUID id) throws Exception {
        return submit("POST", KRAAL + "/" + id + "/cancel", token, null);
    }

    JsonNode family(String token, UUID id) throws Exception {
        return ok(app("GET", FAMILY + "/" + id, token, null));
    }

    HttpResponse<String> calendar(String token, LocalDate from, LocalDate to, UUID member) throws Exception {
        return app("GET", "/v1/family/calendar?from=" + from + "&to=" + to + (member == null ? "" : "&memberId=" + member), token, null);
    }

    static List<String> titles(JsonNode page) {
        List<String> r = new java.util.ArrayList<>();
        page.path("activities").forEach(a -> r.add(a.path("title").asString()));
        return r;
    }

    static JsonNode memberOf(JsonNode activity, UUID member) {
        for (JsonNode m : activity.path("members")) {
            if (m.path("id").asString().equals(member.toString())) {
                return m;
            }
        }
        throw new AssertionError("Not in the activity: " + member + " " + activity);
    }

    JsonNode authorization(String token, UUID activity, UUID member) throws Exception {
        return ok(app("GET", FAMILY + "/" + activity + "/authorization?memberId=" + member, token, null));
    }

    void toSection(Group g, UUID member, UUID section) throws Exception {
        assertThat(sql(g.id(), "update groups.membership set section_id = '" + section + "' where person_id = '" + member + "'")).isEqualTo("1");
        UUID from = section.equals(g.troop()) ? g.cubs() : g.troop();
        permissions.withdraw(List.of(Tuple.of(FgaObject.section(from), Relations.SECTION, FgaObject.member(member))));
        permissions.grant(List.of(Tuple.of(FgaObject.section(section), Relations.SECTION, FgaObject.member(member))));
    }

    /** The mother of that family loses the right over the member, by another guardian's decision for instance. */
    void withoutRight(Group g, int family, UUID member, String right) throws Exception {
        assertThat(sql(g.id(), "update groups.guardian_rights d set rights = array_remove(rights, '" + right + "') from groups.guardianship t"
                + " where t.id = d.guardianship_id and t.member_id = '" + member + "' and t.guardian_id = '"
                + g.families().get(family).mother().person() + "'")).isEqualTo("1");
        permissions.withdraw(List.of(Tuple.of(FgaObject.account(g.families().get(family).mother().account()), Relations.ofRight(right),
                FgaObject.member(member))));
    }

    void adult(Group g, UUID member) throws Exception {
        assertThat(sql(g.id(), "update groups.person set birth_date = '" + today(g.zone()).minusYears(19) + "' where id = '" + member + "'"))
                .isEqualTo("1");
    }
}
