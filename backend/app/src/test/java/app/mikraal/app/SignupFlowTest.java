package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.activities.api.ActivityOffers;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.id.Ids;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/** Package 12. What the tests about whoever signs up for an activity share. Made-up data. */
abstract class SignupFlowTest extends ActivityFlowTest {

    static final String SIGNUPS = "/v1/family/activity-signups";

    @Autowired
    ActivityOffers offers;

    LocalDate in(int days) {
        return today(MADRID).plusDays(days);
    }

    /** For the cubs, in 20 days, with 10 to sign up. */
    JsonNode outing(Group g, String conditions) throws Exception {
        return published(g, outing("Salida a la sierra", forSection(g.cubs()), dates(in(20), in(21)),
                "\"until\":\"" + in(10) + "\"" + (conditions.isEmpty() ? "" : "," + conditions)));
    }

    static String signature(JsonNode text) {
        return "\"versionId\":\"" + text.path("versionId").asString() + "\",\"language\":\"" + text.path("language").asString()
                + "\",\"wording\":\"" + text.path("wording").asString() + "\",\"sha256\":\"" + text.path("sha256").asString() + "\"";
    }

    static String item(UUID id, UUID member) {
        return "{\"id\":\"" + id + "\",\"memberId\":\"" + member + "\"}";
    }

    /** Reads the authorization of the first one and signs it for all of them. */
    HttpResponse<String> signUp(String token, UUID activity, UUID... members) throws Exception {
        List<String> items = new ArrayList<>();
        for (UUID m : members) {
            items.add(item(Ids.newId(), m));
        }
        return signUpWith(token, activity, authorization(token, activity, members[0]), items);
    }

    HttpResponse<String> signUpWith(String token, UUID activity, JsonNode text, List<String> items) throws Exception {
        return app("POST", FAMILY + "/" + activity + "/signups", token, "{" + signature(text) + ",\"items\":[" + String.join(",", items) + "]}");
    }

    static JsonNode only(JsonNode signups) {
        assertThat(signups.path("signups")).hasSize(1);
        return signups.path("signups").get(0);
    }

    HttpResponse<String> wait(String token, UUID activity, UUID member) throws Exception {
        return app("POST", FAMILY + "/" + activity + "/waitlist", token, item(Ids.newId(), member));
    }

    HttpResponse<String> authorize(String token, UUID activity, JsonNode signup) throws Exception {
        return authorizeWith(token, id(signup), Ids.newId(),
                authorization(token, activity, UUID.fromString(signup.path("memberId").asString())));
    }

    HttpResponse<String> authorizeWith(String token, UUID signup, UUID signature, JsonNode text) throws Exception {
        return app("POST", SIGNUPS + "/" + signup + "/authorization", token, "{\"id\":\"" + signature + "\"," + signature(text) + "}");
    }

    HttpResponse<String> leave(String token, UUID signup) throws Exception {
        return app("POST", SIGNUPS + "/" + signup + "/cancel", token, null);
    }

    HttpResponse<String> onTheSpot(String token, UUID activity, UUID member) throws Exception {
        return submit("POST", KRAAL + "/" + activity + "/signups", token, item(Ids.newId(), member));
    }

    HttpResponse<String> offer(String token, UUID activity, UUID signup) throws Exception {
        return submit("POST", KRAAL + "/" + activity + "/signups/" + signup + "/offer", token, null);
    }

    JsonNode signups(String token, UUID activity) throws Exception {
        return ok(get(KRAAL + "/" + activity + "/signups", token));
    }

    static String status(JsonNode signup) {
        return signup.path("status").asString();
    }

    /** As the family sees it now. */
    JsonNode mine(String token, UUID activity, UUID member) throws Exception {
        return memberOf(family(token, activity), member).path("signup");
    }

    static List<String> events(Group g, String type) throws Exception {
        return all("select envelope->>'data' from activities.outbox where tenant_id = '" + g.id() + "' and type = 'activities." + type
                + "' order by id");
    }

    static String stored(String sql) throws Exception {
        return all(sql).get(0);
    }

    static String signaturesOf(JsonNode activity) throws Exception {
        return stored("select count(*) from groups.signature where document_type_id = '" + id(activity) + "'");
    }
}
