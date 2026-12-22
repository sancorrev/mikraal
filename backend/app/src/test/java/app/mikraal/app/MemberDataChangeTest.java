package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.TestDatabase;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 08, first part: the member's data change by request and the secretary decides each field. Every test works
 * with new families (applied and admitted into Brezo's troop), except where it reads the seed. Made-up data only.
 */
class MemberDataChangeTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final UUID BREZO = SeedData.group("brezo");
    static final UUID DRAGO = SeedData.group("drago");
    static final String ALL_RIGHTS = "[\"view\",\"documents\",\"sign\",\"pay\",\"notices\",\"pickup\"]";
    static final UUID LUCIA = SeedData.person("brezo", "lucia");
    static final UUID MARIO = SeedData.person("brezo", "mario");
    static final UUID NOA = SeedData.person("drago", "noa");
    static final UUID MARIO_REQUEST = UUID.fromString("019af232-b2a1-7a51-8b41-1a2b3c4d5e71");

    // --- Helpers ----------------------------------------------------------------------------------------------

    record Family(String token, UUID member, String surnames) {
    }

    static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    static List<String> strings(JsonNode array) {
        List<String> r = new ArrayList<>();
        array.forEach(n -> r.add(n.asString()));
        return r;
    }

    HttpResponse<String> app(String method, String path, String token, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .method(method, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json))
                .header("Content-Type", "application/json").header("Mikraal-App", "android/1.0.0");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    String session(String key, UUID group) throws Exception {
        String token = Tokens.withSecondFactor(SeedData.subject(key), sid());
        set(token, group);
        return token;
    }

    String familySession(String key, UUID group) throws Exception {
        String token = Tokens.of(SeedData.subject(key), sid());
        set(token, group);
        return token;
    }

    void set(String token, UUID group) throws Exception {
        HttpResponse<String> r = submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + group + "\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
    }

    HttpResponse<String> kraal(String key, String method, String path, String json) throws Exception {
        return submit(method, path, session(key, BREZO), json);
    }

    /** A new account applies for a child in Brezo's troop (born 2014: round age 12) and Irene admits it. */
    Family family(String rights) throws Exception {
        String subject = UUID.randomUUID().toString();
        String token = Tokens.with(subject, sid(), Map.of("email", "data-" + subject.substring(0, 8) + "@example.com",
                "email_verified", true));
        HttpResponse<String> created = submit("POST", "/v1/accounts", token,
                "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}");
        assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
        String surnames = "Datos " + subject.substring(0, 6);
        UUID id = Ids.newId();
        String draft = "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO + "\",\"forWhom\":\"child\",\"member\":{\"name\":\"Iker\","
                + "\"surnames\":\"" + surnames + "\",\"birthDate\":\"2014-05-05\"},\"guardians\":[{\"name\":\"Madre\",\"surnames\":\""
                + surnames + "\",\"relationship\":\"mother\",\"isMe\":true}],\"emergencyContact\":{\"name\":\"Abuela\","
                + "\"phone\":\"+34 600 000 000\"}}";
        assertThat(app("POST", "/v1/family/enrollments", token, draft).statusCode()).isEqualTo(200);
        assertThat(app("POST", "/v1/family/enrollments/" + id + "/submit", token, null).statusCode()).isEqualTo(200);
        HttpResponse<String> admitted = submit("POST", "/v1/kraal/enrollments/" + id + "/admit", session("irene", BREZO),
                "{\"rights\":[{\"index\":0,\"rights\":" + rights + "}]}");
        assertThat(admitted.statusCode()).as(admitted.body()).isEqualTo(200);
        set(token, BREZO);
        return new Family(token, UUID.fromString(read(admitted).path("memberId").asString()), surnames);
    }

    static String address(String line) {
        return "{\"line\":\"" + line + "\",\"postalCode\":\"28801\",\"municipality\":\"Alcalá de Henares\",\"province\":\"Madrid\"}";
    }

    static String change(UUID id, String fields, String before, String value) {
        return "{\"id\":\"" + id + "\",\"fields\":" + fields + ",\"before\":" + before + ",\"value\":" + value + "}";
    }

    HttpResponse<String> send(Family f, UUID id, String fields, String before, String value) throws Exception {
        return app("POST", "/v1/family/children/" + f.member() + "/data-change-requests", f.token(), change(id, fields, before, value));
    }

    UUID sent(Family f, String fields, String before, String value) throws Exception {
        UUID id = Ids.newId();
        HttpResponse<String> r = send(f, id, fields, before, value);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(read(r).path("status").asString()).isEqualTo("submitted");
        return id;
    }

    HttpResponse<String> resolve(String key, UUID request, String decisions) throws Exception {
        return kraal(key, "POST", "/v1/kraal/data-change-requests/" + request + "/resolve", "{\"decisions\":" + decisions + "}");
    }

    JsonNode familyList(Family f) throws Exception {
        HttpResponse<String> r = app("GET", "/v1/family/children/" + f.member() + "/data-change-requests", f.token(), null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    JsonNode childRecord(Family f) throws Exception {
        HttpResponse<String> r = app("GET", "/v1/family/children/" + f.member(), f.token(), null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    String as(String role, UUID group, String sql) throws Exception {
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), role, role);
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

    String events(UUID group, String like) throws Exception {
        return as("groups_owner", group, "select coalesce(string_agg(type || ' ' || envelope::text, ' ' order by type), '')"
                + " from groups.outbox where envelope::text like '%" + like + "%'");
    }

    // --- The family asks, the secretary decides each field ----------------------------------------------------

    @Test
    void approving_the_address_and_rejecting_the_phone_leaves_each_in_its_place_and_the_family_sees_the_reason() throws Exception {
        Family f = family(ALL_RIGHTS);
        JsonNode empty = familyList(f);
        assertThat(empty.path("changeRequests")).isEmpty();
        assertThat(empty.path("schoolAsked").asBoolean()).isTrue();
        assertThat(empty.path("current").path("address").isMissingNode()).isTrue();

        UUID id = sent(f, "[\"address\",\"phone\"]", "{}",
                "{\"address\":" + address("Calle Inventada 8") + ",\"phone\":\"600 111 222\"}");
        // The record says which fields have a change pending.
        assertThat(strings(childRecord(f).path("pendingDataFields"))).containsExactly("address", "phone");

        // The secretary's inbox: who and which fields.
        HttpResponse<String> inbox = kraal("pablo", "GET", "/v1/kraal/data-change-requests", null);
        assertThat(inbox.statusCode()).isEqualTo(200);
        JsonNode mine = null;
        for (JsonNode c : read(inbox).path("changeRequests")) {
            if (c.path("id").asString().equals(id.toString())) {
                mine = c;
            }
        }
        assertThat(mine).isNotNull();
        assertThat(strings(mine.path("fields"))).containsExactly("address", "phone");
        assertThat(mine.path("member").path("surnames").asString()).isEqualTo(f.surnames());

        HttpResponse<String> opened = kraal("pablo", "GET", "/v1/kraal/data-change-requests/" + id, null);
        assertThat(opened.statusCode()).as(opened.body()).isEqualTo(200);
        assertThat(read(opened).path("canResolve").asBoolean()).isTrue();
        assertThat(read(opened).path("capacity").asString()).isEqualTo("guardian");
        assertThat(read(opened).path("value").path("address").path("line").asString()).isEqualTo("Calle Inventada 8");

        HttpResponse<String> r = resolve("pablo", id, "[{\"field\":\"address\",\"decision\":\"approve\"},"
                + "{\"field\":\"phone\",\"decision\":\"reject\",\"reason\":\"Es el teléfono de la madre (prueba)\"}]");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(read(r).path("status").asString()).isEqualTo("adjusted");
        assertThat(read(r).path("resolvedBy").path("name").asString()).isEqualTo("Pablo");

        // Each one in its place: the address in the record, the phone as it was.
        JsonNode record = childRecord(f);
        assertThat(record.path("address").path("line").asString()).isEqualTo("Calle Inventada 8");
        assertThat(record.path("phone").isMissingNode()).isTrue();
        assertThat(record.path("pendingDataFields")).isEmpty();
        JsonNode kraalRecord = read(kraal("pablo", "GET", "/v1/kraal/members/" + f.member(), null));
        assertThat(kraalRecord.path("address").path("postalCode").asString()).isEqualTo("28801");
        assertThat(kraalRecord.path("pendingDataChangeId").isMissingNode()).isTrue();

        // The family sees what it sent, each decision and the reason of the rejected one.
        JsonNode seen = familyList(f).path("changeRequests").get(0);
        assertThat(seen.path("status").asString()).isEqualTo("adjusted");
        assertThat(seen.path("value").path("phone").asString()).isEqualTo("600 111 222");
        assertThat(seen.path("decisions").get(1).path("reason").asString()).isEqualTo("Es el teléfono de la madre (prueba)");
        assertThat(seen.path("submittedBy").path("isMe").asBoolean()).isTrue();
        assertThat(seen.has("resolvedBy")).isFalse();
        assertThat(seen.has("current")).isFalse();

        // The event names the fields, never their values.
        String events = events(BREZO, id.toString());
        assertThat(events).contains("groups.member-data-changed.v1").contains("\"address\"").doesNotContain("phone")
                .doesNotContain("Calle Inventada").doesNotContain("600 111 222");
    }

    @Test
    void if_the_address_changed_after_the_family_opened_the_form_the_review_shows_the_three_values() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID first = sent(f, "[\"address\"]", "{}", "{\"address\":" + address("Calle Primera 1") + "}");
        assertThat(resolve("pablo", first, "[{\"field\":\"address\",\"decision\":\"approve\"}]").statusCode()).isEqualTo(200);

        // The form was opened before that approval: in front of the family there was nothing yet.
        UUID second = sent(f, "[\"address\"]", "{}", "{\"address\":" + address("Calle Segunda 2") + "}");
        JsonNode review = read(kraal("marta", "GET", "/v1/kraal/data-change-requests/" + second, null));
        assertThat(review.path("before").path("address").isMissingNode()).isTrue();
        assertThat(review.path("current").path("address").path("line").asString()).isEqualTo("Calle Primera 1");
        assertThat(review.path("value").path("address").path("line").asString()).isEqualTo("Calle Segunda 2");
        assertThat(strings(review.path("currentChanged"))).containsExactly("address");

        // Once decided, the three values stay as they were when it was decided.
        HttpResponse<String> r = resolve("marta", second, "[{\"field\":\"address\",\"decision\":\"approve\"}]");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(read(r).path("current").path("address").path("line").asString()).isEqualTo("Calle Primera 1");
        assertThat(childRecord(f).path("address").path("line").asString()).isEqualTo("Calle Segunda 2");
    }

    @Test
    void a_rejected_change_alters_nothing_and_keeps_what_the_family_sent() throws Exception {
        Family f = family(ALL_RIGHTS);
        long version = childRecord(f).path("version").asLong();
        UUID id = sent(f, "[\"name\",\"phone\"]", "{\"name\":\"Iker\"}", "{\"name\":\"Íker\",\"phone\":\"600 333 444\"}");
        HttpResponse<String> r = resolve("pablo", id, "[{\"field\":\"name\",\"decision\":\"reject\",\"reason\":\"Falta el DNI (prueba)\"},"
                + "{\"field\":\"phone\",\"decision\":\"reject\",\"reason\":\"No es suyo (prueba)\"}]");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(read(r).path("status").asString()).isEqualTo("rejected");
        JsonNode record = childRecord(f);
        assertThat(record.path("name").asString()).isEqualTo("Iker");
        assertThat(record.path("phone").isMissingNode()).isTrue();
        assertThat(record.path("version").asLong()).isEqualTo(version);
        JsonNode seen = familyList(f).path("changeRequests").get(0);
        assertThat(seen.path("value").path("name").asString()).isEqualTo("Íker");
        assertThat(seen.path("value").path("phone").asString()).isEqualTo("600 333 444");
        // Nothing changed: no event.
        assertThat(events(BREZO, id.toString())).doesNotContain("member-data-changed");
    }

    @Test
    void a_birth_date_that_leaves_the_section_is_told_to_the_coordination_and_moves_nobody() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID id = sent(f, "[\"birthDate\"]", "{\"birthDate\":\"2014-05-05\"}", "{\"birthDate\":\"2010-05-05\"}");
        JsonNode review = read(kraal("pablo", "GET", "/v1/kraal/data-change-requests/" + id, null));
        assertThat(review.path("outsideSectionAge").asBoolean()).isTrue();
        HttpResponse<String> r = resolve("pablo", id, "[{\"field\":\"birthDate\",\"decision\":\"approve\"}]");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        JsonNode record = read(kraal("irene", "GET", "/v1/kraal/members/" + f.member(), null));
        assertThat(record.path("birthDate").asString()).isEqualTo("2010-05-05");
        assertThat(record.path("outsideSectionAge").asBoolean()).isTrue();
        assertThat(record.path("section").path("type").asString()).isEqualTo("troop");
        assertThat(events(BREZO, id.toString())).contains("\"outsideSectionAge\": true");

        // A birth date within the section's ages says nothing.
        UUID back = sent(f, "[\"birthDate\"]", "{\"birthDate\":\"2010-05-05\"}", "{\"birthDate\":\"2013-01-01\"}");
        assertThat(read(kraal("pablo", "GET", "/v1/kraal/data-change-requests/" + back, null)).path("outsideSectionAge").asBoolean())
                .isFalse();
    }

    @Test
    void a_new_request_replaces_the_open_one_and_a_retry_is_the_same() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID id = Ids.newId();
        String body = "{\"phone\":\"600 555 666\"}";
        assertThat(send(f, id, "[\"phone\"]", "{}", body).statusCode()).isEqualTo(200);
        HttpResponse<String> again = send(f, id, "[\"phone\"]", "{}", body);
        assertThat(again.statusCode()).isEqualTo(200);
        assertThat(read(again).path("id").asString()).isEqualTo(id.toString());
        UUID second = sent(f, "[\"phone\",\"school\"]", "{}", "{\"phone\":\"600 555 666\",\"school\":\"Colegio Inventado 2\"}");
        assertThat(as("groups_owner", BREZO, "select status from groups.member_data_change_request where id = '" + id + "'"))
                .isEqualTo("withdrawn");
        JsonNode list = familyList(f).path("changeRequests");
        assertThat(list).hasSize(1);
        assertThat(list.get(0).path("id").asString()).isEqualTo(second.toString());
        // The withdrawn one cannot be decided.
        problem(resolve("pablo", id, "[{\"field\":\"phone\",\"decision\":\"approve\"}]"), 409, "change-request-already-resolved");
        // Concurrent retries of one submission leave one row and no server error.
        UUID third = Ids.newId();
        List<CompletableFuture<HttpResponse<String>>> all = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            all.add(CompletableFuture.supplyAsync(() -> {
                try {
                    return send(f, third, "[\"phone\"]", "{}", "{\"phone\":\"600 777 888\"}");
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }));
        }
        for (CompletableFuture<HttpResponse<String>> c : all) {
            assertThat(c.get().statusCode()).as(c.get().body()).isEqualTo(200);
        }
        assertThat(as("groups_owner", BREZO, "select count(*) from groups.member_data_change_request where id = '" + third + "'"))
                .isEqualTo("1");
    }

    @Test
    void of_two_decisions_at_once_only_the_first_counts() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID id = sent(f, "[\"phone\"]", "{}", "{\"phone\":\"600 999 000\"}");
        String pablo = session("pablo", BREZO);
        String marta = session("marta", BREZO);
        CompletableFuture<HttpResponse<String>> a = CompletableFuture.supplyAsync(() -> call(pablo, id, "approve"));
        CompletableFuture<HttpResponse<String>> b = CompletableFuture.supplyAsync(() -> call(marta, id, "reject"));
        List<Integer> codes = List.of(a.get().statusCode(), b.get().statusCode());
        assertThat(codes).containsExactlyInAnyOrder(200, 409);
        assertThat(as("groups_owner", BREZO, "select count(*) from groups.outbox where type = 'groups.member-data-changed.v1'"
                + " and envelope::text like '%" + id + "%'")).isIn("0", "1");
    }

    private HttpResponse<String> call(String token, UUID id, String decision) {
        try {
            return submit("POST", "/v1/kraal/data-change-requests/" + id + "/resolve", token, "{\"decisions\":[{\"field\":\"phone\","
                    + "\"decision\":\"" + decision + "\"" + ("reject".equals(decision) ? ",\"reason\":\"No (prueba)\"" : "") + "}]}");
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    void an_invalid_change_answers_the_wrong_fields_and_never_their_values() throws Exception {
        Family f = family(ALL_RIGHTS);
        JsonNode p = problem(send(f, Ids.newId(), "[\"phone\",\"unknown\",\"phone\"]", "{}", "{}"), 400, "invalid-request");
        assertThat(strings(p.path("fields"))).containsExactly("fields[1]", "fields[2]");
        p = problem(send(f, Ids.newId(), "[\"name\",\"address\",\"birthDate\"]", "{}",
                "{\"address\":{\"line\":\"Calle Secreta 3\",\"postalCode\":\"2880\",\"municipality\":\"X\"},"
                        + "\"birthDate\":\"2099-01-01\"}"), 400, "invalid-request");
        assertThat(strings(p.path("fields"))).containsExactly("value.name", "value.address", "value.birthDate");
        assertThat(p.toString()).doesNotContain("Calle Secreta").doesNotContain("2880");
        // The same value as the one in front is not a change.
        p = problem(send(f, Ids.newId(), "[\"name\"]", "{\"name\":\"Iker\"}", "{\"name\":\"Iker\"}"), 400, "invalid-request");
        assertThat(strings(p.path("fields"))).containsExactly("value.name");
        // A decision per field, and a reason for a rejection.
        UUID id = sent(f, "[\"phone\",\"school\"]", "{}", "{\"phone\":\"600 000 123\",\"school\":\"Colegio Inventado 3\"}");
        p = problem(resolve("pablo", id, "[{\"field\":\"phone\",\"decision\":\"reject\"}]"), 400, "invalid-request");
        assertThat(strings(p.path("fields"))).containsExactly("decisions[0].reason");
        p = problem(resolve("pablo", id, "[{\"field\":\"phone\",\"decision\":\"approve\"}]"), 400, "invalid-request");
        assertThat(strings(p.path("fields"))).containsExactly("decisions");
        p = problem(resolve("pablo", id, "[{\"field\":\"name\",\"decision\":\"approve\"},{\"field\":\"phone\",\"decision\":\"maybe\"}]"),
                400, "invalid-request");
        assertThat(strings(p.path("fields"))).containsExactly("decisions[0].field", "decisions[1].decision");
    }

    @Test
    void the_school_only_if_the_group_asks_for_it() throws Exception {
        Family f = family(ALL_RIGHTS);
        String marta = session("marta", BREZO);
        JsonNode settings = read(get("/v1/kraal/settings", marta));
        assertThat(settings.path("askSchool").asBoolean()).isTrue();
        String visibility = settings.path("visibility").asString();
        boolean open = settings.path("enrollmentOpen").asBoolean();
        try {
            HttpResponse<String> off = submit("PUT", "/v1/kraal/settings", marta,
                    "{\"visibility\":\"" + visibility + "\",\"enrollmentOpen\":" + open + ",\"askSchool\":false}");
            assertThat(off.statusCode()).as(off.body()).isEqualTo(200);
            assertThat(read(off).path("askSchool").asBoolean()).isFalse();
            assertThat(familyList(f).path("schoolAsked").asBoolean()).isFalse();
            JsonNode p = problem(send(f, Ids.newId(), "[\"school\"]", "{}", "{\"school\":\"Colegio Inventado\"}"), 400,
                    "invalid-request");
            assertThat(strings(p.path("fields"))).containsExactly("fields[0]");
            // Without the field, the setting stays as it is.
            HttpResponse<String> kept = submit("PUT", "/v1/kraal/settings", marta,
                    "{\"visibility\":\"" + visibility + "\",\"enrollmentOpen\":" + open + "}");
            assertThat(read(kept).path("askSchool").asBoolean()).isFalse();
            // Only the group coordination changes it.
            assertThat(submit("PUT", "/v1/kraal/settings", session("pablo", BREZO),
                    "{\"visibility\":\"" + visibility + "\",\"enrollmentOpen\":" + open + ",\"askSchool\":true}").statusCode())
                    .isEqualTo(403);
        } finally {
            submit("PUT", "/v1/kraal/settings", marta,
                    "{\"visibility\":\"" + visibility + "\",\"enrollmentOpen\":" + open + ",\"askSchool\":true}");
        }
        sent(f, "[\"school\"]", "{}", "{\"school\":\"Colegio Inventado\"}");
    }

    // --- Permissions ----------------------------------------------------------------------------------------

    @Test
    void only_the_secretary_and_the_group_coordination_review_data_changes() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID id = sent(f, "[\"phone\"]", "{}", "{\"phone\":\"600 121 212\"}");
        for (String key : List.of("irene", "raul", "elena")) {
            assertThat(kraal(key, "GET", "/v1/kraal/data-change-requests/" + id, null).statusCode()).as(key).isEqualTo(403);
            assertThat(resolve(key, id, "[{\"field\":\"phone\",\"decision\":\"approve\"}]").statusCode()).as(key).isEqualTo(403);
        }
        // Whoever sees a roster but does not review gets an empty inbox; whoever sees none, 403.
        JsonNode irene = read(kraal("irene", "GET", "/v1/kraal/data-change-requests", null));
        assertThat(irene.path("changeRequests").toString()).doesNotContain(id.toString());
        assertThat(kraal("elena", "GET", "/v1/kraal/data-change-requests", null).statusCode()).isEqualTo(403);
        // The family cannot review, and the kraal routes are not for it.
        assertThat(app("POST", "/v1/kraal/data-change-requests/" + id + "/resolve", f.token(),
                "{\"decisions\":[{\"field\":\"phone\",\"decision\":\"approve\"}]}").statusCode()).isEqualTo(403);
        assertThat(get("/v1/kraal/data-change-requests", f.token()).statusCode()).isEqualTo(403);
        // The group coordination can.
        assertThat(resolve("marta", id, "[{\"field\":\"phone\",\"decision\":\"approve\"}]").statusCode()).isEqualTo(200);
    }

    @Test
    void a_guardian_needs_the_documents_right_to_ask_and_view_or_documents_to_see_the_requests() throws Exception {
        Family f = family("[\"view\",\"sign\",\"pay\",\"notices\",\"pickup\"]");
        JsonNode p = problem(send(f, Ids.newId(), "[\"phone\"]", "{}", "{\"phone\":\"600 343 434\"}"), 403, "missing-right");
        assertThat(p.path("right").asString()).isEqualTo("documents");
        assertThat(familyList(f).path("changeRequests")).isEmpty();
        Family g = family("[\"sign\"]");
        p = problem(app("GET", "/v1/family/children/" + g.member() + "/data-change-requests", g.token(), null), 403, "missing-right");
        assertThat(p.path("right").asString()).isEqualTo("view");
        // Someone else's child answers like a missing one.
        problem(app("GET", "/v1/family/children/" + f.member() + "/data-change-requests", g.token(), null), 404, "not-found");
        problem(send(new Family(g.token(), f.member(), ""), Ids.newId(), "[\"phone\"]", "{}", "{\"phone\":\"600 000 999\"}"),
                404, "not-found");
    }

    @Test
    void the_adult_holder_asks_about_themselves_and_others_are_not_holders() throws Exception {
        String sofia = familySession("sofia", BREZO);
        JsonNode mine = read(app("GET", "/v1/family/me/data-change-requests", sofia, null));
        String phone = mine.path("current").path("phone").asString(null);
        String next = "600 " + String.valueOf(System.nanoTime()).substring(4, 7) + " 000";
        HttpResponse<String> r = app("POST", "/v1/family/me/data-change-requests", sofia,
                change(Ids.newId(), "[\"phone\"]", phone == null ? "{}" : "{\"phone\":\"" + phone + "\"}", "{\"phone\":\"" + next + "\"}"));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        UUID id = UUID.fromString(read(r).path("id").asString());
        JsonNode review = read(kraal("pablo", "GET", "/v1/kraal/data-change-requests/" + id, null));
        assertThat(review.path("capacity").asString()).isEqualTo("holder");
        assertThat(strings(read(app("GET", "/v1/family/me/record", sofia, null)).path("pendingDataFields"))).containsExactly("phone");
        String ana = familySession("ana", BREZO);
        problem(app("GET", "/v1/family/me/data-change-requests", ana, null), 404, "not-a-holder");
        problem(app("POST", "/v1/family/me/data-change-requests", ana, change(Ids.newId(), "[\"phone\"]", "{}",
                "{\"phone\":\"600 000 000\"}")), 404, "not-a-holder");
    }

    // --- Isolation, seed and sessions -------------------------------------------------------------------------

    @Test
    void another_group_never_sees_or_touches_a_data_change() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID id = sent(f, "[\"phone\"]", "{}", "{\"phone\":\"600 456 456\"}");
        String tomas = session("tomas", DRAGO);
        problem(get("/v1/kraal/data-change-requests/" + id, tomas), 404, "not-found");
        problem(submit("POST", "/v1/kraal/data-change-requests/" + id + "/resolve", tomas,
                "{\"decisions\":[{\"field\":\"phone\",\"decision\":\"approve\"}]}"), 404, "not-found");
        assertThat(get("/v1/kraal/data-change-requests", tomas).body()).doesNotContain(id.toString());
        // Iván (Drago) asks for Lucía (Brezo): she does not exist for him.
        String ivan = familySession("ivan", DRAGO);
        problem(app("GET", "/v1/family/children/" + LUCIA + "/data-change-requests", ivan, null), 404, "not-found");
        problem(app("POST", "/v1/family/children/" + LUCIA + "/data-change-requests", ivan,
                change(Ids.newId(), "[\"phone\"]", "{}", "{\"phone\":\"600 000 111\"}")), 404, "not-found");
        // Iván asks for Noa in Drago, where the school is not asked; Brezo's secretary does not see it.
        problem(app("POST", "/v1/family/children/" + NOA + "/data-change-requests", ivan,
                change(Ids.newId(), "[\"school\"]", "{}", "{\"school\":\"Colegio Inventado\"}")), 400, "invalid-request");
        UUID noa = Ids.newId();
        HttpResponse<String> r = app("POST", "/v1/family/children/" + NOA + "/data-change-requests", ivan,
                change(noa, "[\"phone\"]", "{}", "{\"phone\":\"600 000 222\"}"));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        problem(kraal("pablo", "GET", "/v1/kraal/data-change-requests/" + noa, null), 404, "not-found");
        assertThat(kraal("pablo", "GET", "/v1/kraal/data-change-requests", null).body()).doesNotContain(noa.toString());
        assertThat(as("groups_app", BREZO, "select count(*) from groups.member_data_change_request where id = '" + noa + "'"))
                .isEqualTo("0");
        assertThat(as("groups_app", DRAGO, "select count(*) from groups.member_data_change_request where id = '" + noa + "'"))
                .isEqualTo("1");
        // Drago's coordinator decides it.
        assertThat(submit("POST", "/v1/kraal/data-change-requests/" + noa + "/resolve", tomas,
                "{\"decisions\":[{\"field\":\"phone\",\"decision\":\"reject\",\"reason\":\"Prueba\"}]}").statusCode()).isEqualTo(200);
    }

    @Test
    void the_seeded_data_reads_back_as_written() throws Exception {
        String ana = familySession("ana", BREZO);
        JsonNode lucia = read(app("GET", "/v1/family/children/" + LUCIA + "/data-change-requests", ana, null));
        assertThat(lucia.path("current").path("address").path("municipality").asString()).isEqualTo("Alcalá de Henares");
        JsonNode inbox = read(kraal("pablo", "GET", "/v1/kraal/data-change-requests", null));
        boolean seeded = false;
        for (JsonNode c : inbox.path("changeRequests")) {
            seeded |= c.path("member").path("id").asString().equals(MARIO.toString());
        }
        // Mario's seeded request waits for the secretary unless an earlier run of Bruno replaced it.
        String status = as("groups_owner", BREZO, "select status from groups.member_data_change_request where id = '" + MARIO_REQUEST + "'");
        assertThat(seeded || !"submitted".equals(status)).isTrue();
    }

    @Test
    void without_a_session_nothing_is_served() throws Exception {
        UUID x = Ids.newId();
        for (String[] op : new String[][] {
                {"GET", "/v1/family/children/" + LUCIA + "/data-change-requests"},
                {"POST", "/v1/family/children/" + LUCIA + "/data-change-requests"},
                {"GET", "/v1/family/me/data-change-requests"},
                {"POST", "/v1/family/me/data-change-requests"},
                {"GET", "/v1/kraal/data-change-requests"},
                {"GET", "/v1/kraal/data-change-requests/" + x},
                {"POST", "/v1/kraal/data-change-requests/" + x + "/resolve"}}) {
            HttpResponse<String> r = app(op[0], op[1], null, op[0].equals("GET") ? null : "{}");
            assertThat(r.statusCode()).as(op[0] + " " + op[1]).isEqualTo(401);
        }
    }
}
