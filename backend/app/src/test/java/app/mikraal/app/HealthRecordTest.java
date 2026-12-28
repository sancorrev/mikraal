package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.TestDatabase;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 07: the health record. Every test works with new families (applied and admitted into Brezo's troop, whose
 * coordinator is Irene), except where it reads the seed. The content is made up; each test uses its own marker so
 * that it can look for it in the database, the events, the dump and the answers.
 */
/* Early: it reads the seeded records before other classes change them. */
@org.junit.jupiter.api.Order(2)
class HealthRecordTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final UUID BREZO = SeedData.group("brezo");
    static final UUID DRAGO = SeedData.group("drago");
    static final String ALL_RIGHTS = "[\"view\",\"documents\",\"sign\",\"pay\",\"notices\",\"pickup\"]";
    static final UUID LUCIA = SeedData.person("brezo", "lucia");
    static final UUID NOA = SeedData.person("drago", "noa");
    static final UUID NOA_REQUEST = UUID.fromString("019af232-b295-7d45-8f35-6f7a8b9c0d65");
    static final UUID SWIM = UUID.fromString("019af232-b290-7e40-8a30-1a2b3c4d5e60");

    @Autowired
    FieldEncryption encryption;

    // --- Helpers ----------------------------------------------------------------------------------------------

    record Family(String token, UUID member, String surnames) {
    }

    static List<String> strings(JsonNode array) {
        List<String> r = new ArrayList<>();
        array.forEach(n -> r.add(n.asString()));
        return r;
    }

    static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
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

    record Account(String subject, String email, String token) {
    }

    Account newAccount() throws Exception {
        String subject = UUID.randomUUID().toString();
        String email = "health-" + subject.substring(0, 8) + "@example.com";
        String token = Tokens.with(subject, sid(), Map.of("email", email, "email_verified", true));
        HttpResponse<String> r = submit("POST", "/v1/accounts", token,
                "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return new Account(subject, email, token);
    }

    /** A new account applies for a child in Brezo's troop and Irene admits it with the rights given. */
    Family family(String rights) throws Exception {
        Account a = newAccount();
        String surnames = "Salud " + a.subject().substring(0, 6);
        UUID id = Ids.newId();
        String draft = "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO + "\",\"forWhom\":\"child\",\"member\":{\"name\":\"Iker\","
                + "\"surnames\":\"" + surnames + "\",\"birthDate\":\"2014-05-05\"},\"guardians\":[{\"name\":\"Madre\",\"surnames\":\""
                + surnames + "\",\"relationship\":\"mother\",\"isMe\":true}],\"emergencyContact\":{\"name\":\"Abuela\","
                + "\"phone\":\"+34 600 000 000\"}}";
        assertThat(app("POST", "/v1/family/enrollments", a.token(), draft).statusCode()).isEqualTo(200);
        assertThat(app("POST", "/v1/family/enrollments/" + id + "/submit", a.token(), null).statusCode()).isEqualTo(200);
        HttpResponse<String> admitted = submit("POST", "/v1/kraal/enrollments/" + id + "/admit", session("irene", BREZO),
                "{\"rights\":[{\"index\":0,\"rights\":" + rights + "}]}");
        assertThat(admitted.statusCode()).as(admitted.body()).isEqualTo(200);
        UUID member = UUID.fromString(read(admitted).path("memberId").asString());
        set(a.token(), BREZO);
        return new Family(a.token(), member, surnames);
    }

    static String content(String marker) {
        return content(marker, "5 ml");
    }

    /** A record with an allergy (the marker), a medicine, «no» to the diet and nothing answered about conditions. */
    static String content(String marker, String dose) {
        return "{\"allergies\":{\"answer\":\"yes\",\"items\":[{\"what\":\"" + marker + "\",\"reaction\":\"Ronchas\","
                + "\"action\":\"Antihistamínico y avisar a la familia\"}]},\"medication\":{\"answer\":\"yes\",\"items\":[{\"name\":"
                + "\"Jarabe inventado\",\"dose\":\"" + dose + "\",\"schedule\":\"Por la noche\",\"carriesIt\":true}]},"
                + "\"diet\":{\"answer\":\"no\"},\"conditions\":{\"answer\":\"unanswered\"},\"observations\":{\"answer\":\"no\"},"
                + "\"emergencyContacts\":[{\"name\":\"Abuela inventada\",\"phone\":\"600000001\",\"relationship\":\"abuela\"}]}";
    }

    JsonNode familyRecord(String token, UUID member) throws Exception {
        HttpResponse<String> r = app("GET", "/v1/family/children/" + member + "/health", token, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(r.headers().firstValue("Cache-Control")).contains("no-store");
        return read(r);
    }

    static String declaration(JsonNode record) {
        JsonNode d = record.path("declaration");
        return "{\"version\":\"" + d.path("version").asString() + "\",\"language\":\"" + d.path("language").asString()
                + "\",\"wording\":\"" + d.path("wording").asString() + "\",\"sha256\":\"" + d.path("sha256").asString() + "\"}";
    }

    HttpResponse<String> send(String token, UUID member, UUID id, String content, String declaration) throws Exception {
        return app("POST", "/v1/family/children/" + member + "/health/change-requests", token,
                "{\"id\":\"" + id + "\",\"content\":" + content + ",\"declaration\":" + declaration + "}");
    }

    /** Reads the record and sends it with the declaration shown; returns the change request id. */
    UUID sendOk(Family f, String content) throws Exception {
        UUID id = Ids.newId();
        HttpResponse<String> r = send(f.token(), f.member(), id, content, declaration(familyRecord(f.token(), f.member())));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(r.headers().firstValue("Cache-Control")).contains("no-store");
        return id;
    }

    HttpResponse<String> kraal(String key, String method, String path, String json) throws Exception {
        return submit(method, path, session(key, BREZO), json);
    }

    HttpResponse<String> approve(UUID request) throws Exception {
        return kraal("irene", "POST", "/v1/kraal/health-change-requests/" + request + "/approve", null);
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

    long audits(UUID member, String action) throws Exception {
        return Long.parseLong(as("platform_app", BREZO, "select count(*) from platform.audit where data = 'health.record'"
                + " and subject_id = '" + member + "' and action = '" + action + "'"));
    }

    String events(UUID group, String like) throws Exception {
        return as("groups_owner", group, "select coalesce(string_agg(type || ' ' || envelope::text, ' ' order by type), '')"
                + " from groups.outbox where envelope::text like '%" + like + "%'");
    }

    // --- The family sends, the section coordination reviews ---------------------------------------------------

    @Test
    void a_guardian_sends_the_record_the_section_coordination_approves_it_and_both_see_it_as_written() throws Exception {
        Family f = family(ALL_RIGHTS);
        JsonNode empty = familyRecord(f.token(), f.member());
        assertThat(empty.has("approved")).isFalse();
        assertThat(empty.path("canSubmit").asBoolean()).isTrue();
        assertThat(empty.path("declaration").path("wording").asString()).isEqualTo("guardian");
        assertThat(empty.path("declaration").path("text").asString()).contains("BORRADOR");
        assertThat(empty.path("suggestedContacts").get(0).path("name").asString()).isEqualTo("Madre");
        assertThat(empty.path("form").path("fields").get(0).path("id").asString()).isEqualTo(SWIM.toString());

        String marker = "Alergia-inventada-" + f.member().toString().substring(24);
        UUID id = Ids.newId();
        String c = content(marker);
        c = c.substring(0, c.length() - 1) + ",\"extraFields\":[{\"fieldId\":\"" + SWIM + "\",\"answer\":\"no\"}]}";
        HttpResponse<String> sent = send(f.token(), f.member(), id, c, declaration(empty));
        assertThat(sent.statusCode()).as(sent.body()).isEqualTo(200);
        assertThat(read(sent).path("status").asString()).isEqualTo("submitted");
        // A retry with the same id returns the same request and never leaves two.
        HttpResponse<String> retry = send(f.token(), f.member(), id, c, declaration(empty));
        assertThat(retry.statusCode()).isEqualTo(200);
        assertThat(read(retry).path("id").asString()).isEqualTo(id.toString());
        assertThat(as("groups_owner", BREZO, "select count(*) from groups.health_change_request where member_id = '"
                + f.member() + "'")).isEqualTo("1");

        JsonNode pending = familyRecord(f.token(), f.member());
        assertThat(pending.path("pendingChange").path("id").asString()).isEqualTo(id.toString());
        assertThat(pending.path("pendingChange").path("submitted").path("allergies").path("items").get(0).path("what").asString())
                .isEqualTo(marker);

        // The inbox says only that there is a health record change, never the content.
        HttpResponse<String> inbox = kraal("irene", "GET", "/v1/kraal/health-change-requests", null);
        assertThat(inbox.statusCode()).isEqualTo(200);
        assertThat(inbox.body()).contains(id.toString()).contains("\"kind\":\"health-record\"").doesNotContain(marker)
                .doesNotContain("allergies");

        HttpResponse<String> change = kraal("irene", "GET", "/v1/kraal/health-change-requests/" + id, null);
        assertThat(change.statusCode()).as(change.body()).isEqualTo(200);
        assertThat(change.headers().firstValue("Cache-Control")).contains("no-store");
        JsonNode ch = read(change);
        assertThat(ch.path("canResolve").asBoolean()).isTrue();
        assertThat(ch.path("capacity").asString()).isEqualTo("guardian");
        assertThat(ch.path("submittedBy").path("name").asString()).isEqualTo("Madre");
        assertThat(ch.path("submitted").path("allergies").path("items").get(0).path("what").asString()).isEqualTo(marker);

        HttpResponse<String> approved = approve(id);
        assertThat(approved.statusCode()).as(approved.body()).isEqualTo(200);
        assertThat(read(approved).path("status").asString()).isEqualTo("approved");
        assertThat(read(approved).path("resolvedBy").path("name").asString()).isEqualTo("Irene");

        HttpResponse<String> open = kraal("irene", "GET", "/v1/kraal/members/" + f.member() + "/health", null);
        assertThat(open.statusCode()).as(open.body()).isEqualTo(200);
        assertThat(open.headers().firstValue("Cache-Control")).contains("no-store");
        JsonNode k = read(open);
        assertThat(k.path("accessRecorded").asBoolean()).isTrue();
        assertThat(k.has("pendingChange")).isFalse();
        assertThat(k.path("approved").path("outcome").asString()).isEqualTo("approved");
        assertThat(k.path("approved").path("reviewedBy").path("name").asString()).isEqualTo("Irene");
        assertThat(k.path("approved").path("content").path("extraFields").get(0).path("answer").asString()).isEqualTo("no");

        JsonNode mine = familyRecord(f.token(), f.member());
        assertThat(mine.has("pendingChange")).isFalse();
        assertThat(mine.path("lastResolution").path("status").asString()).isEqualTo("approved");
        assertThat(mine.path("approved").path("content").path("medication").path("items").get(0).path("schedule").asString())
                .isEqualTo("Por la noche");
        assertThat(mine.path("approved").path("content").path("medication").path("items").get(0).path("carriesIt").asBoolean()).isTrue();
    }

    @Test
    void no_and_unanswered_are_stored_and_shown_differently() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID id = sendOk(f, content("Polen-" + f.member().toString().substring(24)));
        assertThat(approve(id).statusCode()).isEqualTo(200);
        JsonNode family = familyRecord(f.token(), f.member()).path("approved").path("content");
        assertThat(family.path("diet").path("answer").asString()).isEqualTo("no");
        assertThat(family.path("conditions").path("answer").asString()).isEqualTo("unanswered");
        JsonNode kraal = read(kraal("marta", "GET", "/v1/kraal/members/" + f.member() + "/health", null)).path("approved").path("content");
        assertThat(kraal.path("diet").path("answer").asString()).isEqualTo("no");
        assertThat(kraal.path("conditions").path("answer").asString()).isEqualTo("unanswered");
        assertThat(kraal.path("diet").has("details")).isFalse();
    }

    @Test
    void with_a_change_under_review_the_coordination_sees_the_approved_version_and_the_notice() throws Exception {
        Family f = family(ALL_RIGHTS);
        String first = "Primera-" + f.member().toString().substring(24);
        String second = "Segunda-" + f.member().toString().substring(24);
        assertThat(approve(sendOk(f, content(first))).statusCode()).isEqualTo(200);
        UUID pending = sendOk(f, content(second));
        JsonNode k = read(kraal("irene", "GET", "/v1/kraal/members/" + f.member() + "/health", null));
        assertThat(k.path("approved").path("content").path("allergies").path("items").get(0).path("what").asString()).isEqualTo(first);
        assertThat(k.path("pendingChange").path("id").asString()).isEqualTo(pending.toString());
        assertThat(k.toString()).doesNotContain(second);
        // Opening the change shows what differs from the approved version.
        JsonNode ch = read(kraal("irene", "GET", "/v1/kraal/health-change-requests/" + pending, null));
        assertThat(ch.path("current").path("allergies").path("items").get(0).path("what").asString()).isEqualTo(first);
        assertThat(strings(ch.path("changes"))).containsExactly("allergies.items[0].what");
        // A new submission withdraws the open one.
        UUID third = sendOk(f, content("Tercera-" + f.member().toString().substring(24)));
        assertThat(as("groups_owner", BREZO, "select status from groups.health_change_request where id = '" + pending + "'"))
                .isEqualTo("withdrawn");
        assertThat(read(kraal("irene", "GET", "/v1/kraal/members/" + f.member() + "/health", null)).path("pendingChange")
                .path("id").asString()).isEqualTo(third.toString());
    }

    @Test
    void an_adjustment_shows_the_family_what_changed_and_a_rejection_keeps_the_approved_version() throws Exception {
        Family f = family(ALL_RIGHTS);
        String marker = "Ajuste-" + f.member().toString().substring(24);
        UUID id = sendOk(f, content(marker));
        HttpResponse<String> adjusted = kraal("irene", "POST", "/v1/kraal/health-change-requests/" + id + "/adjust",
                "{\"content\":" + content(marker, "2,5 ml") + ",\"familyMessage\":\"Corregimos la dosis según el informe\"}");
        assertThat(adjusted.statusCode()).as(adjusted.body()).isEqualTo(200);
        assertThat(read(adjusted).path("status").asString()).isEqualTo("adjusted");

        JsonNode mine = familyRecord(f.token(), f.member());
        JsonNode last = mine.path("lastResolution");
        assertThat(last.path("status").asString()).isEqualTo("adjusted");
        assertThat(strings(last.path("changes"))).containsExactly("medication.items[0].dose");
        assertThat(last.path("submitted").path("medication").path("items").get(0).path("dose").asString()).isEqualTo("5 ml");
        assertThat(last.path("result").path("medication").path("items").get(0).path("dose").asString()).isEqualTo("2,5 ml");
        assertThat(last.path("familyMessage").asString()).isEqualTo("Corregimos la dosis según el informe");
        assertThat(mine.path("approved").path("outcome").asString()).isEqualTo("adjusted");
        assertThat(mine.path("approved").path("content").path("medication").path("items").get(0).path("dose").asString())
                .isEqualTo("2,5 ml");

        UUID rejected = sendOk(f, content("Rechazo-" + f.member().toString().substring(24)));
        problem(kraal("irene", "POST", "/v1/kraal/health-change-requests/" + rejected + "/reject", "{}"), 400, "invalid-request");
        HttpResponse<String> r = kraal("irene", "POST", "/v1/kraal/health-change-requests/" + rejected + "/reject",
                "{\"familyMessage\":\"Falta el teléfono de contacto\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        JsonNode after = familyRecord(f.token(), f.member());
        assertThat(after.path("lastResolution").path("status").asString()).isEqualTo("rejected");
        assertThat(after.path("lastResolution").path("familyMessage").asString()).isEqualTo("Falta el teléfono de contacto");
        assertThat(after.path("approved").path("content").path("allergies").path("items").get(0).path("what").asString())
                .isEqualTo(marker);
        // The message is stored encrypted like the record.
        assertThat(as("groups_owner", BREZO, "select encode(family_message, 'escape') from groups.health_change_request"
                + " where id = '" + rejected + "'")).doesNotContain("teléfono").doesNotContain("Falta");
    }

    @Test
    void of_two_decisions_at_once_only_the_first_counts() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID id = sendOk(f, content("Carrera-" + f.member().toString().substring(24)));
        String irene = session("irene", BREZO);
        String marta = session("marta", BREZO);
        CompletableFuture<HttpResponse<String>> a = CompletableFuture.supplyAsync(() -> call(() ->
                submit("POST", "/v1/kraal/health-change-requests/" + id + "/approve", irene, null)));
        CompletableFuture<HttpResponse<String>> b = CompletableFuture.supplyAsync(() -> call(() ->
                submit("POST", "/v1/kraal/health-change-requests/" + id + "/reject", marta, "{\"familyMessage\":\"No\"}")));
        List<Integer> codes = new ArrayList<>(List.of(a.join().statusCode(), b.join().statusCode()));
        assertThat(codes).containsExactlyInAnyOrder(200, 409);
        HttpResponse<String> loser = a.join().statusCode() == 409 ? a.join() : b.join();
        problem(loser, 409, "change-request-already-resolved");
        assertThat(as("groups_owner", BREZO, "select count(*) from groups.health_record_version where member_id = '" + f.member()
                + "'")).isIn("0", "1");
    }

    interface Call {
        HttpResponse<String> run() throws Exception;
    }

    static HttpResponse<String> call(Call c) {
        try {
            return c.run();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    // --- Content and declaration ---------------------------------------------------------------------------------

    @Test
    void an_invalid_content_answers_the_wrong_fields_and_never_their_values() throws Exception {
        Family f = family(ALL_RIGHTS);
        String d = declaration(familyRecord(f.token(), f.member()));
        String secret = "Secreto-" + f.member().toString().substring(24);
        String noWithItems = content(secret).replace("\"allergies\":{\"answer\":\"yes\"", "\"allergies\":{\"answer\":\"no\"");
        HttpResponse<String> r = send(f.token(), f.member(), Ids.newId(), noWithItems, d);
        assertThat(strings(problem(r, 400, "invalid-request").path("fields"))).containsExactly("allergies.items");
        assertThat(r.body()).doesNotContain(secret);

        String yesWithoutDetails = content(secret).replace("\"diet\":{\"answer\":\"no\"}", "\"diet\":{\"answer\":\"yes\"}");
        assertThat(strings(problem(send(f.token(), f.member(), Ids.newId(), yesWithoutDetails, d), 400, "invalid-request")
                .path("fields"))).containsExactly("diet.details");
        String noWithDetails = content(secret).replace("\"diet\":{\"answer\":\"no\"}", "\"diet\":{\"answer\":\"no\",\"details\":\"x\"}");
        assertThat(strings(problem(send(f.token(), f.member(), Ids.newId(), noWithDetails, d), 400, "invalid-request")
                .path("fields"))).containsExactly("diet.details");
        String badAnswer = content(secret).replace("\"conditions\":{\"answer\":\"unanswered\"}", "\"conditions\":{\"answer\":\"maybe\"}");
        assertThat(strings(problem(send(f.token(), f.member(), Ids.newId(), badAnswer, d), 400, "invalid-request")
                .path("fields"))).containsExactly("conditions");
        String missing = content(secret).replace("\"observations\":{\"answer\":\"no\"},", "");
        assertThat(strings(problem(send(f.token(), f.member(), Ids.newId(), missing, d), 400, "invalid-request")
                .path("fields"))).containsExactly("observations");
        String unknownField = content(secret).substring(0, content(secret).length() - 1) + ",\"extraFields\":[{\"fieldId\":\""
                + Ids.newId() + "\",\"answer\":\"yes\"}]}";
        assertThat(strings(problem(send(f.token(), f.member(), Ids.newId(), unknownField, d), 400, "invalid-request")
                .path("fields"))).containsExactly("extraFields[0]");
        String textForYesNo = content(secret).substring(0, content(secret).length() - 1) + ",\"extraFields\":[{\"fieldId\":\""
                + SWIM + "\",\"text\":\"sí\"}]}";
        problem(send(f.token(), f.member(), Ids.newId(), textForYesNo, d), 400, "invalid-request");
        String noCarries = content(secret).replace(",\"carriesIt\":true", "");
        assertThat(strings(problem(send(f.token(), f.member(), Ids.newId(), noCarries, d), 400, "invalid-request")
                .path("fields"))).containsExactly("medication.items[0].carriesIt");
        problem(send(f.token(), f.member(), Ids.newId(), "null", d), 400, "invalid-request");
        assertThat(as("groups_owner", BREZO, "select count(*) from groups.health_change_request where member_id = '" + f.member()
                + "'")).isEqualTo("0");
    }

    @Test
    void the_declaration_signed_is_the_exact_text_shown() throws Exception {
        Family f = family(ALL_RIGHTS);
        JsonNode rec = familyRecord(f.token(), f.member());
        JsonNode d = rec.path("declaration");
        String c = content("Firma-" + f.member().toString().substring(24));
        problem(send(f.token(), f.member(), Ids.newId(), c, declaration(rec).replace(d.path("sha256").asString(), "0".repeat(64))),
                400, "text-mismatch");
        problem(send(f.token(), f.member(), Ids.newId(), c, declaration(rec).replace("\"guardian\"", "\"adult\"")), 400, "text-mismatch");
        problem(send(f.token(), f.member(), Ids.newId(), c, declaration(rec).replace("\"es-ES\"", "\"eu-ES\"")), 400, "text-mismatch");
        JsonNode outdated = problem(send(f.token(), f.member(), Ids.newId(), c,
                declaration(rec).replace(d.path("version").asString(), "2025-0")), 409, "text-version-outdated");
        assertThat(outdated.path("currentVersion").asString()).isEqualTo(d.path("version").asString());
        UUID ok = sendOk(f, c);
        assertThat(as("groups_owner", BREZO, "select declaration_wording || ' ' || declaration_sha256 || ' ' || app_version"
                + " from groups.health_change_request where id = '" + ok + "'"))
                .isEqualTo("guardian " + d.path("sha256").asString() + " android/1.0.0");
        // The language follows the request, with its fallback: Basque falls back to Spanish (no invented translations).
        HttpResponse<String> eu = get("/v1/family/children/" + f.member() + "/health", f.token(), "Accept-Language", "eu-ES",
                "Mikraal-App", "android/1.0.0");
        assertThat(read(eu).path("declaration").path("language").asString()).isEqualTo("es-ES");
    }

    // --- Who sees it --------------------------------------------------------------------------------------------

    @Test
    void the_secretary_the_treasurer_and_a_scouter_without_a_position_are_refused_and_the_attempt_is_recorded() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID id = sendOk(f, content("Negado-" + f.member().toString().substring(24)));
        long before = audits(f.member(), "denied");
        for (String key : List.of("pablo", "elena", "raul")) {
            problem(kraal(key, "GET", "/v1/kraal/members/" + f.member() + "/health", null), 403, "forbidden");
        }
        assertThat(audits(f.member(), "denied")).isEqualTo(before + 3);
        problem(kraal("pablo", "GET", "/v1/kraal/health-change-requests/" + id, null), 403, "forbidden");
        problem(kraal("raul", "POST", "/v1/kraal/health-change-requests/" + id + "/approve", null), 403, "forbidden");
        assertThat(audits(f.member(), "denied")).isEqualTo(before + 5);
        // No opening by a position was recorded (the family's own openings are audited as the family's).
        assertThat(as("platform_app", BREZO, "select count(*) from platform.audit where subject_id = '" + f.member()
                + "' and action = 'read' and on_behalf_of like 'position:%'")).isEqualTo("0");
        // Their inboxes do not show it; the group coordinator's does.
        assertThat(kraal("pablo", "GET", "/v1/kraal/health-change-requests", null).body()).doesNotContain(id.toString());
        assertThat(kraal("raul", "GET", "/v1/kraal/health-change-requests", null).body()).doesNotContain(id.toString());
        assertThat(kraal("marta", "GET", "/v1/kraal/health-change-requests", null).body()).contains(id.toString());
        problem(kraal("elena", "GET", "/v1/kraal/health-change-requests", null), 403, "forbidden");
        assertThat(as("groups_owner", BREZO, "select status from groups.health_change_request where id = '" + id + "'"))
                .isEqualTo("submitted");
    }

    @Test
    void each_opening_is_exactly_one_audit_entry_with_the_person_and_the_position_and_the_family_sees_them() throws Exception {
        Family f = family(ALL_RIGHTS);
        assertThat(approve(sendOk(f, content("Audit-" + f.member().toString().substring(24)))).statusCode()).isEqualTo(200);
        long reads = audits(f.member(), "read");
        assertThat(kraal("irene", "GET", "/v1/kraal/members/" + f.member() + "/health", null).statusCode()).isEqualTo(200);
        assertThat(audits(f.member(), "read")).isEqualTo(reads + 1);
        assertThat(as("platform_app", BREZO, "select account_id || ' ' || on_behalf_of from platform.audit where subject_id = '"
                + f.member() + "' and action = 'read' order by occurred_at desc, id desc limit 1"))
                .isEqualTo(SeedData.account("irene").id("id") + " position:section_coordinator");
        assertThat(kraal("marta", "GET", "/v1/kraal/members/" + f.member() + "/health", null).statusCode()).isEqualTo(200);
        assertThat(audits(f.member(), "read")).isEqualTo(reads + 2);
        assertThat(as("platform_app", BREZO, "select on_behalf_of from platform.audit where subject_id = '" + f.member()
                + "' and action = 'read' order by occurred_at desc, id desc limit 1")).isEqualTo("position:group_coordinator");

        HttpResponse<String> accesses = app("GET", "/v1/family/children/" + f.member() + "/health/accesses", f.token(), null);
        assertThat(accesses.statusCode()).as(accesses.body()).isEqualTo(200);
        JsonNode list = read(accesses).path("accesses");
        assertThat(list.get(0).path("name").asString()).isEqualTo("Marta");
        assertThat(list.get(0).path("position").asString()).isEqualTo("group_coordinator");
        assertThat(list.get(1).path("name").asString()).isEqualTo("Irene");
        assertThat(list.get(1).path("position").asString()).isEqualTo("section_coordinator");
        // The family's own openings are audited but are not "the group viewing it".
        for (JsonNode a : list) {
            assertThat(a.path("position").asString()).isIn("group_coordinator", "section_coordinator");
        }
        assertThat(as("platform_app", BREZO, "select count(*) from platform.audit where subject_id = '" + f.member()
                + "' and on_behalf_of = 'link:guardian' and action = 'read'")).isNotEqualTo("0");
    }

    @Test
    void if_the_audit_cannot_be_written_the_record_is_not_shown() throws Exception {
        Family f = family(ALL_RIGHTS);
        String marker = "Cerrado-" + f.member().toString().substring(24);
        assertThat(approve(sendOk(f, content(marker))).statusCode()).isEqualTo(200);
        String irene = session("irene", BREZO);
        try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement s = c.createStatement()) {
            s.execute("revoke insert on platform.audit from platform_app");
            try {
                HttpResponse<String> k = get("/v1/kraal/members/" + f.member() + "/health", irene);
                assertThat(k.statusCode()).isEqualTo(500);
                assertThat(k.body()).doesNotContain(marker);
                HttpResponse<String> fam = app("GET", "/v1/family/children/" + f.member() + "/health", f.token(), null);
                assertThat(fam.statusCode()).isEqualTo(500);
                assertThat(fam.body()).doesNotContain(marker);
            } finally {
                s.execute("grant insert on platform.audit to platform_app");
            }
        }
        assertThat(get("/v1/kraal/members/" + f.member() + "/health", irene).body()).contains(marker);
    }

    @Test
    void removing_a_guardians_view_right_blocks_them_at_once() throws Exception {
        Family f = family(ALL_RIGHTS);
        familyRecord(f.token(), f.member());
        JsonNode member = read(kraal("marta", "GET", "/v1/kraal/members/" + f.member(), null));
        UUID guardian = UUID.fromString(member.path("guardians").get(0).path("personId").asString());
        HttpResponse<String> r = kraal("marta", "PUT", "/v1/kraal/members/" + f.member() + "/guardians/" + guardian + "/rights",
                "{\"rights\":[\"documents\",\"sign\",\"pay\",\"notices\",\"pickup\"],\"reason\":\"Resolución judicial (prueba)\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        problem(app("GET", "/v1/family/children/" + f.member() + "/health", f.token(), null), 403, "missing-right");
        problem(app("GET", "/v1/family/children/" + f.member() + "/health/accesses", f.token(), null), 403, "missing-right");
        problem(send(f.token(), f.member(), Ids.newId(), content("x"), "{\"version\":\"v\",\"language\":\"es-ES\",\"wording\":"
                + "\"guardian\",\"sha256\":\"" + "0".repeat(64) + "\"}"), 403, "missing-right");
    }

    @Test
    void a_guardian_needs_the_view_right_to_see_it_and_also_documents_to_send_it() throws Exception {
        Family noView = family("[\"documents\",\"sign\"]");
        problem(app("GET", "/v1/family/children/" + noView.member() + "/health", noView.token(), null), 403, "missing-right");
        Family viewOnly = family("[\"view\"]");
        JsonNode rec = familyRecord(viewOnly.token(), viewOnly.member());
        assertThat(rec.path("canSubmit").asBoolean()).isFalse();
        JsonNode p = problem(send(viewOnly.token(), viewOnly.member(), Ids.newId(), content("x"), declaration(rec)), 403, "missing-right");
        assertThat(p.path("right").asString()).isEqualTo("documents");
    }

    @Test
    void the_holder_sees_and_sends_their_own_record_and_others_are_not_holders() throws Exception {
        // Sofía, 18, holder of her own record.
        String sofia = familySession("sofia", BREZO);
        HttpResponse<String> r = app("GET", "/v1/family/me/health", sofia, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(r.headers().firstValue("Cache-Control")).contains("no-store");
        JsonNode rec = read(r);
        assertThat(rec.path("declaration").path("wording").asString()).isEqualTo("adult");
        assertThat(rec.path("memberId").asString()).isEqualTo(SeedData.person("brezo", "sofia").toString());
        UUID id = Ids.newId();
        HttpResponse<String> sent = app("POST", "/v1/family/me/health/change-requests", sofia, "{\"id\":\"" + id + "\",\"content\":"
                + content("Holder-" + id.toString().substring(24)) + ",\"declaration\":" + declaration(rec) + "}");
        assertThat(sent.statusCode()).as(sent.body()).isEqualTo(200);
        assertThat(read(sent).path("status").asString()).isEqualTo("submitted");
        assertThat(as("groups_owner", BREZO, "select capacity from groups.health_change_request where id = '" + id + "'"))
                .isEqualTo("holder");
        HttpResponse<String> accesses = app("GET", "/v1/family/me/health/accesses", sofia, null);
        assertThat(accesses.statusCode()).isEqualTo(200);
        // Ana is not a holder.
        String ana = familySession("ana", BREZO);
        problem(app("GET", "/v1/family/me/health", ana, null), 404, "not-a-holder");
        problem(app("GET", "/v1/family/me/health/accesses", ana, null), 404, "not-a-holder");
        problem(app("POST", "/v1/family/me/health/change-requests", ana, "{\"id\":\"" + Ids.newId() + "\",\"content\":" + content("x")
                + ",\"declaration\":" + declaration(rec) + "}"), 404, "not-a-holder");
    }

    // --- Encryption, events, the dump and the round key -------------------------------------------------------

    @Test
    void the_content_is_never_in_plain_text_in_the_database_the_events_or_a_dump() throws Exception {
        Family f = family(ALL_RIGHTS);
        String marker = "Penicilina-Volcado-" + f.member().toString().substring(24);
        UUID id = sendOk(f, content(marker));
        HttpResponse<String> adjusted = kraal("irene", "POST", "/v1/kraal/health-change-requests/" + id + "/adjust",
                "{\"content\":" + content(marker, "Dosis-Volcado") + ",\"familyMessage\":\"Mensaje-Volcado\"}");
        assertThat(adjusted.statusCode()).as(adjusted.body()).isEqualTo(200);
        String dump = TestDatabase.dump();
        assertThat(dump).contains("health_change_request").contains(id.toString());
        assertThat(dump).doesNotContain(marker).doesNotContain("Dosis-Volcado").doesNotContain("Mensaje-Volcado")
                .doesNotContain("Jarabe inventado");
        // The events carry identifiers only.
        String submitted = events(BREZO, id.toString());
        assertThat(submitted).contains("groups.health-change-submitted.v1").contains("groups.health-record-updated.v1");
        assertThat(submitted).doesNotContain(marker).doesNotContain("allerg").doesNotContain("Jarabe").doesNotContain("Mensaje");
        // The application role reads only ciphertext too.
        assertThat(as("groups_app", BREZO, "select encode(content, 'escape') from groups.health_change_request where id = '"
                + id + "'")).doesNotContain(marker);
    }

    @Test
    void once_the_round_key_is_destroyed_the_record_cannot_be_recovered_and_the_family_can_send_it_again() throws Exception {
        Family f = family(ALL_RIGHTS);
        String marker = "Destruida-" + f.member().toString().substring(24);
        UUID request = sendOk(f, content(marker));
        assertThat(approve(request).statusCode()).isEqualTo(200);
        UUID version = UUID.fromString(as("groups_owner", BREZO, "select id from groups.health_record_version where member_id = '"
                + f.member() + "' and valid_to is null"));
        // Moves this record to a round of its own (closed, made up for the test), so that destroying its key touches
        // nothing else in the shared test database.
        UUID round = Ids.newId();
        as("groups_owner", BREZO, "insert into groups.round (id, tenant_id, name, valid_from, valid_to, status) values ('" + round
                + "', '" + BREZO + "', 'Ronda destruida (prueba)', '2019-09-01', '2020-07-31', 'closed')");
        CurrentContext.with(Context.system(BREZO), () -> {
            reseal("health_change_request", request, round);
            reseal("health_record_version", version, round);
            encryption.destroyKey(round);
        });
        String irene = session("irene", BREZO);
        HttpResponse<String> k = get("/v1/kraal/members/" + f.member() + "/health", irene);
        assertThat(k.statusCode()).as(k.body()).isEqualTo(200);
        assertThat(read(k).path("unreadable").asBoolean()).isTrue();
        assertThat(read(k).has("approved")).isFalse();
        problem(get("/v1/kraal/health-change-requests/" + request, irene), 410, "health-record-unreadable");
        JsonNode fam = familyRecord(f.token(), f.member());
        assertThat(fam.path("unreadable").asBoolean()).isTrue();
        assertThat(fam.has("approved")).isFalse();
        assertThat(fam.toString()).doesNotContain(marker);
        assertThat(TestDatabase.dump()).doesNotContain(marker);
        // The ciphertext is still there, but nothing can read it. The family sends it again and it can be reviewed.
        assertThat(as("groups_owner", BREZO, "select count(*) from groups.health_record_version where id = '" + version + "'"))
                .isEqualTo("1");
        UUID again = sendOk(f, content("Otra-vez-" + f.member().toString().substring(24)));
        HttpResponse<String> ch = get("/v1/kraal/health-change-requests/" + again, irene);
        assertThat(ch.statusCode()).as(ch.body()).isEqualTo(200);
        assertThat(read(ch).has("current")).isFalse();
        assertThat(approve(again).statusCode()).isEqualTo(200);
        assertThat(read(get("/v1/kraal/members/" + f.member() + "/health", irene)).has("unreadable")).isFalse();
    }

    private void reseal(String table, UUID id, UUID round) {
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "groups_owner", "groups_owner");
             Statement s = c.createStatement()) {
            s.execute("select set_config('app.tenant_id', '" + BREZO + "', false)");
            byte[] old;
            try (ResultSet rs = s.executeQuery("select content from groups." + table + " where id = '" + id + "'")) {
                rs.next();
                old = rs.getBytes(1);
            }
            String plain = encryption.decrypt(old, new FieldEncryption.Location(table, "content", id));
            try (PreparedStatement p = c.prepareStatement("update groups." + table + " set content = ?, round_id = ? where id = ?")) {
                p.setBytes(1, encryption.encrypt(round, plain, new FieldEncryption.Location(table, "content", id)));
                p.setObject(2, round);
                p.setObject(3, id);
                assertThat(p.executeUpdate()).isEqualTo(1);
            }
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    // --- The group's extra fields ------------------------------------------------------------------------------------

    @Test
    void the_extra_fields_are_set_by_the_group_coordination_and_a_field_keeps_its_kind() throws Exception {
        HttpResponse<String> form = kraal("irene", "GET", "/v1/kraal/health-form", null);
        assertThat(form.statusCode()).isEqualTo(200);
        assertThat(form.body()).contains(SWIM.toString());
        problem(kraal("elena", "GET", "/v1/kraal/health-form", null), 403, "forbidden");
        String body = "{\"fields\":[{\"id\":\"" + SWIM + "\",\"label\":\"¿Sabe nadar?\",\"kind\":\"yes-no\"}]}";
        problem(kraal("pablo", "PUT", "/v1/kraal/health-form", body), 403, "forbidden");
        problem(kraal("irene", "PUT", "/v1/kraal/health-form", body), 403, "forbidden");
        JsonNode kind = problem(kraal("marta", "PUT", "/v1/kraal/health-form",
                body.replace("\"yes-no\"", "\"text\"")), 400, "invalid-request");
        assertThat(strings(kind.path("fields"))).containsExactly("fields[0].kind");
        StringBuilder six = new StringBuilder("{\"fields\":[");
        for (int i = 0; i < 6; i++) {
            six.append(i == 0 ? "" : ",").append("{\"id\":\"").append(Ids.newId()).append("\",\"label\":\"Campo ").append(i)
                    .append("\",\"kind\":\"text\"}");
        }
        problem(kraal("marta", "PUT", "/v1/kraal/health-form", six + "]}"), 400, "invalid-request");

        // Adds a text field, then removes it: an answer to a removed field is no longer accepted.
        UUID extra = Ids.newId();
        String two = "{\"fields\":[{\"id\":\"" + SWIM + "\",\"label\":\"¿Sabe nadar?\",\"kind\":\"yes-no\"},{\"id\":\"" + extra
                + "\",\"label\":\"Talla de camiseta (prueba)\",\"kind\":\"text\"}]}";
        HttpResponse<String> added = kraal("marta", "PUT", "/v1/kraal/health-form", two);
        assertThat(added.statusCode()).as(added.body()).isEqualTo(200);
        assertThat(read(added).path("fields").size()).isEqualTo(2);
        Family f = family(ALL_RIGHTS);
        String withExtra = content("Campo-" + f.member().toString().substring(24));
        withExtra = withExtra.substring(0, withExtra.length() - 1) + ",\"extraFields\":[{\"fieldId\":\"" + extra
                + "\",\"text\":\"M\"}]}";
        UUID id = sendOk(f, withExtra);
        assertThat(kraal("marta", "PUT", "/v1/kraal/health-form", body).statusCode()).isEqualTo(200);
        problem(send(f.token(), f.member(), Ids.newId(), withExtra, declaration(familyRecord(f.token(), f.member()))), 400,
                "invalid-request");
        // What was sent keeps its answer.
        JsonNode sent = read(kraal("irene", "GET", "/v1/kraal/health-change-requests/" + id, null));
        assertThat(sent.path("submitted").path("extraFields").get(0).path("text").asString()).isEqualTo("M");
        assertThat(read(kraal("irene", "GET", "/v1/kraal/health-form", null)).path("fields").size()).isEqualTo(1);
    }

    // --- Isolation and sessions ---------------------------------------------------------------------------------------

    @Test
    void another_group_never_sees_or_touches_a_record() throws Exception {
        // Drago's coordinator sees Noa's record in Drago, and nothing of Brezo's.
        String tomas = session("tomas", DRAGO);
        HttpResponse<String> noa = get("/v1/kraal/members/" + NOA + "/health", tomas);
        assertThat(noa.statusCode()).as(noa.body()).isEqualTo(200);
        assertThat(noa.body()).contains("Frutos secos");
        problem(get("/v1/kraal/members/" + LUCIA + "/health", tomas), 404, "not-found");
        assertThat(get("/v1/kraal/health-change-requests", tomas).body())
                .doesNotContain(SeedData.person("brezo", "mario").toString());
        // Brezo's coordination does not reach Drago's.
        String marta = session("marta", BREZO);
        problem(get("/v1/kraal/members/" + NOA + "/health", marta), 404, "not-found");
        problem(get("/v1/kraal/health-change-requests/" + NOA_REQUEST, marta), 404, "not-found");
        problem(submit("POST", "/v1/kraal/health-change-requests/" + NOA_REQUEST + "/approve", marta, null), 404, "not-found");
        assertThat(get("/v1/kraal/health-form", marta).body()).doesNotContain("crema solar");
        // A Drago family does not reach a Brezo child.
        String ivan = familySession("ivan", DRAGO);
        problem(app("GET", "/v1/family/children/" + LUCIA + "/health", ivan, null), 404, "not-found");
        problem(app("GET", "/v1/family/children/" + LUCIA + "/health/accesses", ivan, null), 404, "not-found");
        // Carmen, in both groups, with Drago active, does not see Brezo's.
        String carmen = Tokens.withSecondFactor(SeedData.subject("carmen"), sid());
        set(carmen, DRAGO);
        problem(app("GET", "/v1/family/children/" + SeedData.person("brezo", "hugo") + "/health", carmen, null), 404, "not-found");
        // Ana does not see someone else's child.
        String ana = familySession("ana", BREZO);
        problem(app("GET", "/v1/family/children/" + SeedData.person("brezo", "hugo") + "/health", ana, null), 404, "not-found");
        // The audit of one group is not visible from the other.
        assertThat(as("platform_app", DRAGO, "select count(*) from platform.audit where subject_id = '" + LUCIA + "'")).isEqualTo("0");
    }

    @Test
    void the_seeded_records_read_back_as_written() throws Exception {
        String ana = familySession("ana", BREZO);
        JsonNode lucia = familyRecord(ana, LUCIA);
        assertThat(lucia.path("approved").path("content").path("allergies").path("items").get(0).path("what").asString())
                .isEqualTo("Polen de gramíneas (dato inventado)");
        assertThat(lucia.path("approved").path("content").path("conditions").path("answer").asString()).isEqualTo("unanswered");
        JsonNode mario = familyRecord(ana, SeedData.person("brezo", "mario"));
        assertThat(mario.has("approved")).isFalse();
    }

    @Test
    void without_a_session_nothing_is_served() throws Exception {
        UUID x = Ids.newId();
        for (String[] op : new String[][] {
                {"GET", "/v1/family/children/" + LUCIA + "/health"},
                {"POST", "/v1/family/children/" + LUCIA + "/health/change-requests"},
                {"GET", "/v1/family/children/" + LUCIA + "/health/accesses"},
                {"GET", "/v1/family/me/health"},
                {"POST", "/v1/family/me/health/change-requests"},
                {"GET", "/v1/family/me/health/accesses"},
                {"GET", "/v1/kraal/members/" + LUCIA + "/health"},
                {"GET", "/v1/kraal/health-change-requests"},
                {"GET", "/v1/kraal/health-change-requests/" + x},
                {"POST", "/v1/kraal/health-change-requests/" + x + "/approve"},
                {"POST", "/v1/kraal/health-change-requests/" + x + "/adjust"},
                {"POST", "/v1/kraal/health-change-requests/" + x + "/reject"},
                {"GET", "/v1/kraal/health-form"},
                {"PUT", "/v1/kraal/health-form"}}) {
            HttpResponse<String> r = app(op[0], op[1], null, op[0].equals("GET") ? null : "{}");
            assertThat(r.statusCode()).as(op[0] + " " + op[1]).isEqualTo(401);
        }
        // A family session on the kraal's routes is refused.
        String ana = familySession("ana", BREZO);
        assertThat(get("/v1/kraal/members/" + LUCIA + "/health", ana).statusCode()).isEqualTo(403);
        assertThat(get("/v1/kraal/health-change-requests", ana).statusCode()).isEqualTo(403);
    }

    @Test
    void the_family_cannot_review_and_the_kraal_cannot_send() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID id = sendOk(f, content("Roles-" + f.member().toString().substring(24)));
        assertThat(submit("POST", "/v1/kraal/health-change-requests/" + id + "/approve", f.token(), null).statusCode()).isEqualTo(403);
        // Irene is not family of the member: as a family she gets 404 (the member is not hers).
        String irene = session("irene", BREZO);
        problem(app("GET", "/v1/family/children/" + f.member() + "/health", irene, null), 404, "not-found");
    }
}
