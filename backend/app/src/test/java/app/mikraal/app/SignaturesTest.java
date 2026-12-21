package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.clock.AdjustableClock;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.TestDatabase;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 06: signatures and consents. Families are new (applied and admitted, or registered by the secretary), except
 * where Ana signs the group rules for her two children. Types created here are archived at the end; the clock is reset
 * after each test.
 */
class SignaturesTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final UUID BREZO = SeedData.group("brezo");
    static final UUID DRAGO = SeedData.group("drago");
    static final UUID TROOP = SeedData.section("brezo", "troop");
    static final ZoneId MADRID = ZoneId.of("Europe/Madrid");
    static final UUID IMAGE = type("brezo", "image-rights");
    static final UUID RULES = type("brezo", "group-rules");
    static final UUID IMAGE_TEXT = SeedData.groupNode("brezo").list("document_types").stream()
            .filter(t -> t.text("key").equals("image-rights")).findFirst().orElseThrow().id("text");
    static final UUID IMAGE_DRAGO = type("drago", "image-rights");
    static final UUID LUCIA_IMAGE = UUID.fromString("019af232-b288-7c38-8e28-9c0d1e2f3a09");
    static final UUID NOA_IMAGE = UUID.fromString("019af232-b28a-7e3a-8a2a-1e2f3a4b5c11");
    static final String ALL_RIGHTS = "[\"view\",\"documents\",\"sign\",\"pay\",\"notices\",\"pickup\"]";

    @Autowired
    Clock clock;

    @AfterEach
    void resetClock() {
        ((AdjustableClock) clock).reset();
    }

    static UUID type(String group, String key) {
        return SeedData.groupNode(group).list("document_types").stream().filter(t -> t.text("key").equals(key))
                .findFirst().orElseThrow().id("id");
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    record Family(String token, UUID member, String surnames) {
    }

    static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    HttpResponse<String> app(String method, String path, String token, String json, String... headers) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .method(method, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json))
                .header("Content-Type", "application/json").header("Mikraal-App", "android/1.0.0");
        for (int i = 0; i < headers.length; i += 2) {
            b.header(headers[i], headers[i + 1]);
        }
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    HttpResponse<byte[]> bytes(String path, String token) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).GET()
                .header("Mikraal-App", "android/1.0.0");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofByteArray());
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
        String email = "sig-" + subject.substring(0, 8) + "@example.com";
        String token = Tokens.with(subject, sid(), Map.of("email", email, "email_verified", true));
        HttpResponse<String> r = submit("POST", "/v1/accounts", token,
                "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return new Account(subject, email, token);
    }

    /** A new account applies for a child in Brezo's troop and Irene admits it with the rights given. */
    Family family(String rights) throws Exception {
        Account a = newAccount();
        String surnames = "Inventada " + a.subject().substring(0, 6);
        UUID id = Ids.newId();
        String draft = "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO + "\",\"forWhom\":\"child\",\"member\":{\"name\":\"Nahia\","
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

    record Registered(UUID member, UUID guardian, String surnames) {
    }

    /** Manual registration by the secretary of a rover with one guardian, the mother, with every right. */
    Registered registration(LocalDate birth) throws Exception {
        UUID member = Ids.newId();
        UUID guardian = Ids.newId();
        String surnames = "Firma " + member.toString().substring(24);
        String body = "{\"id\":\"" + member + "\",\"name\":\"Alba\",\"surnames\":\"" + surnames + "\",\"birthDate\":\"" + birth
                + "\",\"sectionId\":\"" + SeedData.section("brezo", "rovers") + "\",\"guardians\":[{\"id\":\"" + guardian
                + "\",\"name\":\"Madre\",\"surnames\":\"" + surnames + "\",\"relationship\":\"mother\",\"rights\":" + ALL_RIGHTS + "}]}";
        HttpResponse<String> r = submit("POST", "/v1/kraal/members", session("pablo", BREZO), body);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return new Registered(member, guardian, surnames);
    }

    /** Invites the account to the person (guardian or member) and it accepts; returns a session in Brezo. */
    String link(UUID person, Account a) throws Exception {
        UUID id = Ids.newId();
        HttpResponse<String> inv = submit("POST", "/v1/kraal/invitations", session("pablo", BREZO),
                "{\"invitations\":[{\"id\":\"" + id + "\",\"personId\":\"" + person + "\",\"email\":\"" + a.email() + "\"}]}");
        assertThat(inv.statusCode()).as(inv.body()).isEqualTo(200);
        HttpResponse<String> ok = submit("POST", "/v1/invitations/accept", a.token(), "{\"invitationId\":\"" + id + "\"}");
        assertThat(ok.statusCode()).as(ok.body()).isEqualTo(200);
        String token = Tokens.with(a.subject(), sid(), Map.of("email", a.email(), "email_verified", true));
        set(token, BREZO);
        return token;
    }

    HttpResponse<String> text(String token, UUID type, UUID member, String... headers) throws Exception {
        return app("GET", "/v1/family/documents/" + type + "/text?memberId=" + member, token, null, headers);
    }

    JsonNode readText(String token, UUID type, UUID member) throws Exception {
        HttpResponse<String> r = text(token, type, member);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    record Item(UUID id, UUID member, String answer) {
    }

    HttpResponse<String> sign(String token, JsonNode text, List<Item> items) throws Exception {
        return sign(token, text.path("versionId").asString(), text.path("language").asString(), text.path("wording").asString(),
                text.path("sha256").asString(), items);
    }

    HttpResponse<String> sign(String token, String version, String language, String wording, String sha, List<Item> items)
            throws Exception {
        String list = items.stream().map(i -> "{\"id\":\"" + i.id() + "\",\"memberId\":\"" + i.member() + "\""
                + (i.answer() == null ? "" : ",\"answer\":\"" + i.answer() + "\"") + "}").collect(Collectors.joining(","));
        return app("POST", "/v1/family/signatures", token, "{\"versionId\":\"" + version + "\",\"language\":\"" + language
                + "\",\"wording\":\"" + wording + "\",\"sha256\":\"" + sha + "\",\"items\":[" + list + "]}");
    }

    /** Reads the text and signs it for one member; returns the signature. */
    JsonNode signOne(String token, UUID type, UUID member, String answer) throws Exception {
        JsonNode t = readText(token, type, member);
        HttpResponse<String> r = sign(token, t, List.of(new Item(Ids.newId(), member, answer)));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r).path("signatures").get(0);
    }

    JsonNode familyDocs(String token, UUID member) throws Exception {
        HttpResponse<String> r = app("GET", "/v1/family/children/" + member + "/documents", token, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    static JsonNode document(JsonNode overview, UUID type) {
        for (JsonNode d : overview.path("documents")) {
            JsonNode t = d.has("type") ? d.path("type") : d.path("documentType");
            if (t.path("id").asString().equals(type.toString())) {
                return d;
            }
        }
        throw new AssertionError("No document " + type + " in " + overview);
    }

    static boolean has(JsonNode overview, UUID type) {
        for (JsonNode d : overview.path("documents")) {
            JsonNode t = d.has("type") ? d.path("type") : d.path("documentType");
            if (t.path("id").asString().equals(type.toString())) {
                return true;
            }
        }
        return false;
    }

    JsonNode rosterMember(String token, UUID member, String surnames) throws Exception {
        HttpResponse<String> r = get("/v1/kraal/members?q=" + surnames.replace(" ", "%20"), token);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        for (JsonNode m : read(r).path("members")) {
            if (m.path("id").asString().equals(member.toString())) {
                return m;
            }
        }
        throw new AssertionError("Not in the roster: " + member);
    }

    String asOwner(UUID group, String sql) throws Exception {
        return as("groups_owner", group, sql);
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
        return asOwner(group, "select coalesce(string_agg(type || ' ' || envelope::text, ' ' order by type), '') from groups.outbox"
                + " where envelope::text like '%" + like + "%'");
    }

    UUID createType(String body) throws Exception {
        HttpResponse<String> r = submit("POST", "/v1/kraal/document-types", session("pablo", BREZO), body);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return UUID.fromString(read(r).path("id").asString());
    }

    void archive(UUID type) throws Exception {
        HttpResponse<String> r = submit("PATCH", "/v1/kraal/document-types/" + type, session("marta", BREZO), "{\"archived\":true}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
    }

    static String readAndSign(UUID id, String answerKind, String appliesTo) {
        return "{\"id\":\"" + id + "\",\"name\":\"Consentimiento inventado " + id.toString().substring(24) + "\",\"explanation\":"
                + "\"Prueba\",\"documentClass\":\"read-and-sign\",\"answerKind\":\"" + answerKind + "\",\"category\":\"administrative\","
                + "\"appliesTo\":" + appliesTo + ",\"reviewer\":\"secretary\",\"validity\":\"round\",\"mandatory\":true}";
    }

    static String troopOnly() {
        return "{\"allSections\":false,\"sectionIds\":[\"" + TROOP + "\"]}";
    }

    HttpResponse<String> publish(String token, UUID type, UUID id, String texts) throws Exception {
        return submit("POST", "/v1/kraal/document-types/" + type + "/versions", token,
                "{\"id\":\"" + id + "\",\"requiresNewSignature\":false,\"texts\":" + texts + "}");
    }

    static String sha256(String text) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
    }

    // --- Acceptance criteria ----------------------------------------------------------------------------------

    @Test
    void the_stored_fingerprint_is_the_served_texts_and_a_missing_language_falls_back_to_the_one_recorded() throws Exception {
        Family f = family(ALL_RIGHTS);
        JsonNode before = document(familyDocs(f.token(), f.member()), IMAGE);
        assertThat(before.path("status").asString()).isEqualTo("missing");
        assertThat(before.path("type").path("documentClass").asString()).isEqualTo("read-and-sign");
        assertThat(before.path("type").path("answerKind").asString()).isEqualTo("yes-no");

        // Asked in Catalan: there is only Spanish, so Spanish is shown and recorded.
        HttpResponse<String> r = text(f.token(), IMAGE, f.member(), "Accept-Language", "ca-ES");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        JsonNode t = read(r);
        assertThat(t.path("language").asString()).isEqualTo("es-ES");
        assertThat(t.path("wording").asString()).isEqualTo("guardian");
        assertThat(t.path("versionId").asString()).isEqualTo(IMAGE_TEXT.toString());
        assertThat(t.path("version").asInt()).isEqualTo(1);
        assertThat(t.path("sha256").asString()).isEqualTo(sha256(t.path("text").asString()));
        assertThat(t.path("member").path("personId").asString()).isEqualTo(f.member().toString());
        assertThat(t.path("canSign").asBoolean()).isTrue();
        assertThat(t.path("whoCanSign").toString()).contains("Madre " + f.surnames());
        assertThat(t.path("roundName").asString()).isEqualTo("2026–27");
        assertThat(t.path("signature").isMissingNode() || t.path("signature").isNull()).isTrue();

        UUID id = Ids.newId();
        HttpResponse<String> signed = sign(f.token(), t, List.of(new Item(id, f.member(), "no")));
        assertThat(signed.statusCode()).as(signed.body()).isEqualTo(200);
        JsonNode s = read(signed).path("signatures").get(0);
        assertThat(s.path("id").asString()).isEqualTo(id.toString());
        assertThat(s.path("answer").asString()).isEqualTo("no");
        assertThat(s.path("capacity").asString()).isEqualTo("guardian");
        assertThat(s.path("language").asString()).isEqualTo("es-ES");
        assertThat(s.path("textVersion").asInt()).isEqualTo(1);
        assertThat(s.path("signedByMe").asBoolean()).isTrue();
        assertThat(s.path("signedBy").asString()).isEqualTo("Madre " + f.surnames());

        // The evidence: the exact fingerprint served, language, wording, app version, method and right held.
        assertThat(asOwner(BREZO, "select sha256 || ' ' || language || ' ' || wording || ' ' || app_version || ' ' || method"
                + " || ' ' || right_held || ' ' || capacity from groups.signature where id = '" + id + "'"))
                .isEqualTo(t.path("sha256").asString() + " es-ES guardian android/1.0.0 simple sign guardian");
        assertThat(asOwner(BREZO, "select w.sha256 = s.sha256 from groups.signature s join groups.document_text_wording w"
                + " on w.text_id = s.text_id and w.language = s.language and w.wording = s.wording where s.id = '" + id + "'"))
                .isEqualTo("t");

        // "No" leaves the document up to date.
        JsonNode after = familyDocs(f.token(), f.member());
        assertThat(document(after, IMAGE).path("status").asString()).isEqualTo("up-to-date");
        assertThat(document(after, IMAGE).path("signature").path("answer").asString()).isEqualTo("no");
        assertThat(document(after, IMAGE).path("actionNeeded").asBoolean()).isFalse();

        // A retry returns the same signature; another text or wording is refused.
        HttpResponse<String> again = sign(f.token(), t, List.of(new Item(id, f.member(), "no")));
        assertThat(again.statusCode()).as(again.body()).isEqualTo(200);
        assertThat(asOwner(BREZO, "select count(*) from groups.signature where member_id = '" + f.member() + "'")).isEqualTo("1");
        problem(sign(f.token(), t.path("versionId").asString(), "es-ES", "guardian", "0".repeat(64),
                List.of(new Item(Ids.newId(), f.member(), "yes"))), 400, "text-mismatch");
        problem(sign(f.token(), t.path("versionId").asString(), "es-ES", "adult", t.path("sha256").asString(),
                List.of(new Item(Ids.newId(), f.member(), "yes"))), 400, "text-mismatch");
        problem(sign(f.token(), t, List.of(new Item(Ids.newId(), f.member(), "signed"))), 400, "invalid-request");
        problem(sign(f.token(), t, List.of(new Item(Ids.newId(), f.member(), null))), 400, "invalid-request");

        // The event says who signed what, never the answer.
        String published = events(BREZO, id.toString());
        assertThat(published).contains("groups.document-signed.v1").doesNotContain("\"answer\"").doesNotContain("\"no\"");
    }

    @Test
    void a_new_version_published_while_the_family_reads_rejects_the_old_one_and_shows_the_new() throws Exception {
        UUID type = createType(readAndSign(Ids.newId(), "acknowledge", troopOnly()));
        try {
            Family f = family(ALL_RIGHTS);
            // Without a published text, the type does not exist for families.
            assertThat(has(familyDocs(f.token(), f.member()), type)).isFalse();
            problem(text(f.token(), type, f.member()), 404, "not-found");

            String pablo = session("pablo", BREZO);
            UUID v1 = Ids.newId();
            HttpResponse<String> first = publish(pablo, type, v1, "[{\"language\":\"es-ES\",\"guardian\":\"Normas inventadas, versión 1.\"}]");
            assertThat(first.statusCode()).as(first.body()).isEqualTo(200);
            assertThat(read(first).path("version").asInt()).isEqualTo(1);
            // Publishing again with the same id is the same version.
            assertThat(read(publish(pablo, type, v1, "[{\"language\":\"es-ES\",\"guardian\":\"Otra cosa\"}]")).path("version").asInt())
                    .isEqualTo(1);
            assertThat(document(familyDocs(f.token(), f.member()), type).path("status").asString()).isEqualTo("missing");
            JsonNode read1 = readText(f.token(), type, f.member());
            assertThat(read1.path("text").asString()).isEqualTo("Normas inventadas, versión 1.");

            UUID v2 = Ids.newId();
            HttpResponse<String> second = publish(pablo, type, v2, "[{\"language\":\"es-ES\",\"guardian\":\"Normas inventadas, versión 2.\"},"
                    + "{\"language\":\"eu-ES\",\"guardian\":\"Arau asmatuak, 2. bertsioa.\"}]");
            assertThat(second.statusCode()).as(second.body()).isEqualTo(200);
            assertThat(read(second).path("version").asInt()).isEqualTo(2);

            JsonNode outdated = problem(sign(f.token(), read1, List.of(new Item(Ids.newId(), f.member(), null))), 409,
                    "text-version-outdated");
            assertThat(outdated.path("currentVersionId").asString()).isEqualTo(v2.toString());
            JsonNode read2 = readText(f.token(), type, f.member());
            assertThat(read2.path("version").asInt()).isEqualTo(2);
            assertThat(read2.path("text").asString()).isEqualTo("Normas inventadas, versión 2.");
            // In Basque it is shown and recorded in Basque.
            JsonNode basque = read(text(f.token(), type, f.member(), "Accept-Language", "eu-ES"));
            assertThat(basque.path("language").asString()).isEqualTo("eu-ES");
            JsonNode s = read(sign(f.token(), basque, List.of(new Item(Ids.newId(), f.member(), null)))).path("signatures").get(0);
            assertThat(s.path("answer").asString()).isEqualTo("signed");
            assertThat(s.path("language").asString()).isEqualTo("eu-ES");
            assertThat(s.path("textVersion").asInt()).isEqualTo(2);

            // History of versions, with every wording.
            JsonNode versions = read(get("/v1/kraal/document-types/" + type + "/versions", pablo)).path("versions");
            assertThat(versions.size()).isEqualTo(2);
            assertThat(versions.toString()).contains("Normas inventadas, versión 1.").contains("Arau asmatuak");
            JsonNode types = read(get("/v1/kraal/document-types", pablo)).path("types");
            for (JsonNode x : types) {
                if (x.path("id").asString().equals(type.toString())) {
                    assertThat(x.path("currentTextVersion").asInt()).isEqualTo(2);
                    assertThat(x.path("answerKind").asString()).isEqualTo("acknowledge");
                }
            }
            // A new version that does not need a new signature keeps the one given.
            assertThat(publish(pablo, type, Ids.newId(), "[{\"language\":\"es-ES\",\"guardian\":\"Versión 3 con una errata corregida.\"}]")
                    .statusCode()).isEqualTo(200);
            assertThat(document(familyDocs(f.token(), f.member()), type).path("status").asString()).isEqualTo("up-to-date");
            // One that does, makes it pending again.
            HttpResponse<String> v4 = submit("POST", "/v1/kraal/document-types/" + type + "/versions", pablo, "{\"id\":\""
                    + Ids.newId() + "\",\"requiresNewSignature\":true,\"texts\":[{\"language\":\"es-ES\",\"guardian\":\"Versión 4.\"}]}");
            assertThat(v4.statusCode()).as(v4.body()).isEqualTo(200);
            assertThat(document(familyDocs(f.token(), f.member()), type).path("status").asString()).isEqualTo("missing");
        } finally {
            archive(type);
        }
    }

    @Test
    void publishing_checks_the_wordings_and_the_kind_of_type() throws Exception {
        String pablo = session("pablo", BREZO);
        UUID all = createType(readAndSign(Ids.newId(), "yes-no", "{\"allSections\":true}"));
        try {
            // It reaches adults: the three wordings in every language, and always Spanish.
            JsonNode missing = problem(publish(pablo, all, Ids.newId(), "[{\"language\":\"es-ES\",\"guardian\":\"Texto\"}]"), 400,
                    "wording-missing");
            assertThat(missing.path("fields").toString()).contains("es-ES.adult").contains("es-ES.onBehalf");
            assertThat(problem(publish(pablo, all, Ids.newId(), "[{\"language\":\"ca-ES\",\"guardian\":\"Text\",\"adult\":\"Text\","
                    + "\"onBehalf\":\"Text\"}]"), 400, "wording-missing").path("fields").toString()).contains("es-ES");
            problem(publish(pablo, all, Ids.newId(), "[{\"language\":\"fr-FR\",\"guardian\":\"Texte\"}]"), 400, "invalid-request");
            problem(publish(pablo, all, Ids.newId(), "[]"), 400, "invalid-request");
            assertThat(publish(pablo, all, Ids.newId(), "[{\"language\":\"es-ES\",\"guardian\":\"Texto\",\"adult\":\"Texto\","
                    + "\"onBehalf\":\"Texto\"}]").statusCode()).isEqualTo(200);
        } finally {
            archive(all);
        }
        // A document to provide has no text; an archived type gets no new version.
        problem(publish(pablo, type("brezo", "health-card"), Ids.newId(), "[{\"language\":\"es-ES\",\"guardian\":\"Texto\"}]"), 409,
                "not-read-and-sign");
        problem(publish(pablo, all, Ids.newId(), "[{\"language\":\"es-ES\",\"guardian\":\"T\",\"adult\":\"T\",\"onBehalf\":\"T\"}]"),
                409, "document-type-archived");
        // A read-and-sign type needs how it is answered.
        problem(submit("POST", "/v1/kraal/document-types", pablo, readAndSign(Ids.newId(), "maybe", troopOnly())), 400, "invalid-request");
    }

    /** Found by Bruno: an enumerated field left out answered 500 instead of 400 (immutable sets reject null). */
    @Test
    void a_missing_enumerated_field_is_an_invalid_request_and_never_a_server_error() throws Exception {
        String pablo = session("pablo", BREZO);
        String type = readAndSign(Ids.newId(), "acknowledge", troopOnly());
        problem(submit("POST", "/v1/kraal/document-types", pablo, type.replace("\"answerKind\":\"acknowledge\",", "")), 400, "invalid-request");
        problem(submit("POST", "/v1/kraal/document-types", pablo, type.replace("\"category\":\"administrative\",", "")), 400, "invalid-request");
        problem(submit("POST", "/v1/kraal/document-types", pablo, type.replace("\"documentClass\":\"read-and-sign\",", "")), 400, "invalid-request");
        problem(submit("POST", "/v1/kraal/document-types", pablo, type.replace("\"reviewer\":\"secretary\",", "")), 400, "invalid-request");
        problem(submit("POST", "/v1/kraal/document-types", pablo, type.replace("\"validity\":\"round\",", "")), 400, "invalid-request");
        problem(publish(pablo, IMAGE, Ids.newId(), "[{\"guardian\":\"T\",\"adult\":\"T\",\"onBehalf\":\"T\"}]"), 400, "invalid-request");
        problem(submit("PUT", "/v1/kraal/settings", session("marta", BREZO), "{\"enrollmentOpen\":true}"), 400, "invalid-request");
        Family f = family(ALL_RIGHTS);
        JsonNode t = readText(f.token(), IMAGE, f.member());
        problem(app("POST", "/v1/family/signatures", f.token(), "{\"versionId\":\"" + t.path("versionId").asString()
                + "\",\"language\":\"es-ES\",\"sha256\":\"" + t.path("sha256").asString() + "\",\"items\":[{\"id\":\"" + Ids.newId()
                + "\",\"memberId\":\"" + f.member() + "\",\"answer\":\"yes\"}]}"), 400, "invalid-request");
        problem(app("POST", "/v1/family/files", f.token(), "{\"id\":\"" + Ids.newId() + "\",\"memberId\":\"" + f.member()
                + "\",\"documentTypeId\":\"" + type("brezo", "health-card") + "\",\"size\":10,\"name\":\"x.jpg\"}"), 415, "file-type-not-allowed");
        problem(app("POST", "/v1/family/enrollments", f.token(), "{\"id\":\"" + Ids.newId() + "\",\"groupId\":\"" + BREZO
                + "\",\"member\":{\"name\":\"X\",\"surnames\":\"Y\",\"birthDate\":\"2014-01-01\"}}"), 400, "invalid-request");
    }

    @Test
    void not_even_the_application_role_can_change_or_delete_a_signature_or_a_text() throws Exception {
        for (String role : List.of("groups_app", "groups_owner")) {
            assertThatThrownBy(() -> as(role, BREZO, "update groups.signature set answer = 'yes' where id = '" + LUCIA_IMAGE + "'"))
                    .as(role).isInstanceOf(SQLException.class);
            assertThatThrownBy(() -> as(role, BREZO, "delete from groups.signature where id = '" + LUCIA_IMAGE + "'"))
                    .as(role).isInstanceOf(SQLException.class);
            assertThatThrownBy(() -> as(role, BREZO, "update groups.document_text_wording set body = 'otro' where text_id = '"
                    + IMAGE_TEXT + "'")).as(role).isInstanceOf(SQLException.class);
            assertThatThrownBy(() -> as(role, BREZO, "delete from groups.document_text where id = '" + IMAGE_TEXT + "'"))
                    .as(role).isInstanceOf(SQLException.class);
        }
        assertThatThrownBy(() -> as("groups_app", BREZO, "truncate groups.signature")).isInstanceOf(SQLException.class);
        assertThat(asOwner(BREZO, "select answer from groups.signature where id = '" + LUCIA_IMAGE + "'")).isEqualTo("yes");
    }

    @Test
    void changing_yes_to_no_shows_at_once_in_the_kraal_and_the_history_keeps_both() throws Exception {
        Family f = family(ALL_RIGHTS);
        JsonNode yes = signOne(f.token(), IMAGE, f.member(), "yes");
        String irene = session("irene", BREZO);
        JsonNode kraal = document(read(get("/v1/kraal/members/" + f.member() + "/documents", irene)), IMAGE);
        assertThat(kraal.path("status").asString()).isEqualTo("up-to-date");
        assertThat(kraal.path("signature").path("answer").asString()).isEqualTo("yes");
        assertThat(kraal.path("signature").path("signedBy").path("surnames").asString()).isEqualTo(f.surnames());
        assertThat(rosterMember(irene, f.member(), f.surnames()).path("refusedConsents").size()).isZero();

        JsonNode no = signOne(f.token(), IMAGE, f.member(), "no");
        kraal = document(read(get("/v1/kraal/members/" + f.member() + "/documents", irene)), IMAGE);
        assertThat(kraal.path("signature").path("answer").asString()).isEqualTo("no");
        assertThat(kraal.path("signature").path("id").asString()).isEqualTo(no.path("id").asString());
        JsonNode refused = rosterMember(irene, f.member(), f.surnames()).path("refusedConsents");
        assertThat(refused.size()).isEqualTo(1);
        assertThat(refused.get(0).path("documentTypeId").asString()).isEqualTo(IMAGE.toString());

        // The family sees both in the history, newest first.
        HttpResponse<String> detail = app("GET", "/v1/family/children/" + f.member() + "/documents/" + IMAGE, f.token(), null);
        assertThat(detail.statusCode()).as(detail.body()).isEqualTo(200);
        JsonNode history = read(detail).path("signatures");
        assertThat(history.size()).isEqualTo(2);
        assertThat(history.get(0).path("answer").asString()).isEqualTo("no");
        assertThat(history.get(1).path("id").asString()).isEqualTo(yes.path("id").asString());
        assertThat(asOwner(BREZO, "select replaces::text from groups.signature where id = '" + no.path("id").asString() + "'"))
                .isEqualTo(yes.path("id").asString());
        // The change is published without the answer.
        String changed = events(BREZO, no.path("id").asString());
        assertThat(changed).contains("groups.consent-changed.v1").contains(yes.path("id").asString()).doesNotContain("\"answer\"");
        // Signing "no" again is not a change.
        JsonNode same = signOne(f.token(), IMAGE, f.member(), "no");
        assertThat(events(BREZO, same.path("id").asString())).doesNotContain("groups.consent-changed.v1");
    }

    @Test
    void a_guardian_without_the_sign_right_cannot_sign_through_the_api() throws Exception {
        Family f = family("[\"view\",\"documents\",\"notices\"]");
        JsonNode t = readText(f.token(), IMAGE, f.member());
        assertThat(t.path("canSign").asBoolean()).isFalse();
        assertThat(problem(sign(f.token(), t, List.of(new Item(Ids.newId(), f.member(), "yes"))), 403, "missing-right")
                .path("right").asString()).isEqualTo("sign");
        assertThat(asOwner(BREZO, "select count(*) from groups.signature where member_id = '" + f.member() + "'")).isEqualTo("0");
        // Without even "view", the text is not served.
        Family g = family("[\"notices\"]");
        problem(text(g.token(), IMAGE, g.member()), 403, "missing-right");
    }

    @Test
    void turning_18_while_the_mother_reads_is_accepted_and_recorded_as_on_her_behalf_by_the_server_clock() throws Exception {
        LocalDate today = LocalDate.now(MADRID);
        Registered r = registration(today.minusYears(18).plusDays(1));
        String mother = link(r.guardian(), newAccount());
        JsonNode t = readText(mother, RULES, r.member());
        assertThat(t.path("wording").asString()).isEqualTo("guardian");

        // Midnight passes (group time) while she reads.
        ((AdjustableClock) clock).set(today.plusDays(1).atTime(0, 5).atZone(MADRID).toInstant());
        HttpResponse<String> signed = sign(mother, t, List.of(new Item(Ids.newId(), r.member(), null)));
        assertThat(signed.statusCode()).as(signed.body()).isEqualTo(200);
        JsonNode s = read(signed).path("signatures").get(0);
        assertThat(s.path("capacity").asString()).isEqualTo("on-behalf");
        String id = s.path("id").asString();
        assertThat(asOwner(BREZO, "select capacity || ' ' || wording || ' ' || authorization_confirmed from groups.signature"
                + " where id = '" + id + "'")).isEqualTo("on-behalf guardian false");
        // From now on she is shown the text for acting on her behalf.
        assertThat(readText(mother, RULES, r.member()).path("wording").asString()).isEqualTo("on-behalf");
        JsonNode kraal = document(read(get("/v1/kraal/members/" + r.member() + "/documents", session("marta", BREZO))), RULES);
        assertThat(kraal.path("signature").path("capacity").asString()).isEqualTo("on-behalf");
        assertThat(kraal.path("signature").path("authorizationConfirmed").asBoolean()).isFalse();
    }

    @Test
    void a_mother_cannot_change_to_yes_the_no_her_18_year_old_gave() throws Exception {
        Registered r = registration(LocalDate.now(MADRID).minusYears(19));
        String mother = link(r.guardian(), newAccount());
        // Before he answers, his mother can answer on his behalf.
        JsonNode first = signOne(mother, IMAGE, r.member(), "yes");
        assertThat(first.path("capacity").asString()).isEqualTo("on-behalf");

        String he = link(r.member(), newAccount());
        JsonNode t = readText(he, IMAGE, r.member());
        assertThat(t.path("wording").asString()).isEqualTo("adult");
        JsonNode mine = read(sign(he, t, List.of(new Item(Ids.newId(), r.member(), "no")))).path("signatures").get(0);
        assertThat(mine.path("capacity").asString()).isEqualTo("holder");
        assertThat(app("GET", "/v1/family/me/documents/" + IMAGE, he, null).statusCode()).isEqualTo(200);

        JsonNode hers = readText(mother, IMAGE, r.member());
        assertThat(hers.path("wording").asString()).isEqualTo("on-behalf");
        assertThat(hers.path("signature").path("answer").asString()).isEqualTo("no");
        assertThat(hers.path("signature").path("signedByMe").asBoolean()).isFalse();
        problem(sign(mother, hers, List.of(new Item(Ids.newId(), r.member(), "yes"))), 409, "answer-decided-by-holder");
        problem(sign(mother, hers, List.of(new Item(Ids.newId(), r.member(), "no"))), 409, "answer-decided-by-holder");
        String marta = session("marta", BREZO);
        JsonNode kraal = document(read(get("/v1/kraal/members/" + r.member() + "/documents", marta)), IMAGE);
        assertThat(kraal.path("signature").path("answer").asString()).isEqualTo("no");
        assertThat(kraal.path("signature").path("capacity").asString()).isEqualTo("holder");
        assertThat(rosterMember(marta, r.member(), r.surnames()).path("refusedConsents").toString()).contains(IMAGE.toString());
        // He can change his mind.
        assertThat(signOne(he, IMAGE, r.member(), "yes").path("answer").asString()).isEqualTo("yes");
    }

    @Test
    void with_a_new_round_consents_are_pending_again_and_the_earlier_ones_can_still_be_read() throws Exception {
        Family f = family(ALL_RIGHTS);
        JsonNode s = signOne(f.token(), RULES, f.member(), null);
        assertThat(document(familyDocs(f.token(), f.member()), RULES).path("status").asString()).isEqualTo("up-to-date");

        // A later round, with this member only, far from the seed's dates.
        UUID round = Ids.newId();
        UUID membership = Ids.newId();
        asOwner(BREZO, "insert into groups.round (id, tenant_id, name, valid_from, valid_to, status) values ('" + round + "', '"
                + BREZO + "', '2031–32', '2031-09-01', '2032-08-31', 'pending_setup')");
        asOwner(BREZO, "insert into groups.membership (id, tenant_id, person_id, section_id, round_id, role, valid_from) values ('"
                + membership + "', '" + BREZO + "', '" + f.member() + "', '" + TROOP + "', '" + round + "', 'member', '2031-09-01')");
        try {
            ((AdjustableClock) clock).set(LocalDate.of(2031, 10, 1).atTime(12, 0).atZone(MADRID).toInstant());
            String token = f.token();
            JsonNode docs = familyDocs(token, f.member());
            assertThat(document(docs, RULES).path("status").asString()).isEqualTo("missing");
            assertThat(document(docs, IMAGE).path("status").asString()).isEqualTo("missing");
            JsonNode history = read(app("GET", "/v1/family/children/" + f.member() + "/documents/" + RULES, token, null))
                    .path("signatures");
            assertThat(history.size()).isEqualTo(1);
            assertThat(history.get(0).path("id").asString()).isEqualTo(s.path("id").asString());
            assertThat(history.get(0).path("roundName").asString()).isEqualTo("2026–27");
            assertThat(readText(token, RULES, f.member()).path("roundName").asString()).isEqualTo("2031–32");
        } finally {
            ((AdjustableClock) clock).reset();
            asOwner(BREZO, "delete from groups.membership where id = '" + membership + "'");
            asOwner(BREZO, "delete from groups.round where id = '" + round + "'");
        }
    }

    @Test
    void ana_signs_the_group_rules_for_her_two_children_at_once() throws Exception {
        String ana = familySession("ana", BREZO);
        UUID lucia = SeedData.person("brezo", "lucia");
        UUID mario = SeedData.person("brezo", "mario");
        JsonNode t = readText(ana, RULES, lucia);
        UUID a = Ids.newId();
        UUID b = Ids.newId();
        HttpResponse<String> both = sign(ana, t, List.of(new Item(a, lucia, null), new Item(b, mario, null)));
        assertThat(both.statusCode()).as(both.body()).isEqualTo(200);
        assertThat(read(both).path("signatures").size()).isEqualTo(2);
        assertThat(document(familyDocs(ana, mario), RULES).path("status").asString()).isEqualTo("up-to-date");
        // All or nothing: one member of another family and nothing is saved.
        UUID c = Ids.newId();
        problem(sign(ana, t, List.of(new Item(c, lucia, null), new Item(Ids.newId(), SeedData.person("brezo", "hugo"), null))),
                404, "not-found");
        assertThat(asOwner(BREZO, "select count(*) from groups.signature where id = '" + c + "'")).isEqualTo("0");
        // The same member twice in one request is refused.
        problem(sign(ana, t, List.of(new Item(Ids.newId(), lucia, null), new Item(Ids.newId(), lucia, null))), 400, "invalid-request");
    }

    @Test
    void concurrent_retries_of_one_signature_leave_one_row_and_no_server_error() throws Exception {
        Family f = family(ALL_RIGHTS);
        JsonNode t = readText(f.token(), RULES, f.member());
        UUID id = Ids.newId();
        List<CompletableFuture<HttpResponse<String>>> calls = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            calls.add(CompletableFuture.supplyAsync(() -> {
                try {
                    return sign(f.token(), t, List.of(new Item(id, f.member(), null)));
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }));
        }
        for (CompletableFuture<HttpResponse<String>> c : calls) {
            assertThat(c.get().statusCode()).as(c.get().body()).isEqualTo(200);
        }
        assertThat(asOwner(BREZO, "select count(*) from groups.signature where member_id = '" + f.member() + "'")).isEqualTo("1");
    }

    @Test
    void the_pdf_copy_is_for_the_family_and_whoever_opens_the_record_in_the_kraal() throws Exception {
        Family f = family(ALL_RIGHTS);
        String id = signOne(f.token(), IMAGE, f.member(), "yes").path("id").asString();
        HttpResponse<byte[]> copy = bytes("/v1/family/signatures/" + id + "/copy", f.token());
        assertThat(copy.statusCode()).isEqualTo(200);
        assertThat(copy.headers().firstValue("Content-Type")).hasValueSatisfying(v -> assertThat(v).startsWith("application/pdf"));
        assertThat(copy.headers().firstValue("Cache-Control")).hasValueSatisfying(v -> assertThat(v).contains("no-store"));
        assertThat(copy.headers().firstValue("Content-Disposition")).hasValueSatisfying(v -> assertThat(v).contains(".pdf"));
        assertThat(new String(copy.body(), 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");

        assertThat(bytes("/v1/kraal/signatures/" + id + "/copy", session("irene", BREZO)).statusCode()).isEqualTo(200);
        assertThat(bytes("/v1/kraal/signatures/" + id + "/copy", session("raul", BREZO)).statusCode()).isEqualTo(200);
        problem(get("/v1/kraal/signatures/" + id + "/copy", session("elena", BREZO)), 404, "not-found");
        problem(app("GET", "/v1/family/signatures/" + id + "/copy", familySession("carmen", BREZO), null), 404, "not-found");
        problem(app("GET", "/v1/family/signatures/" + Ids.newId() + "/copy", f.token(), null), 404, "not-found");
    }

    // --- Leaks between groups, permissions and no session ---------------------------------------------------

    @Test
    void nothing_crosses_groups_for_the_family_or_the_kraal() throws Exception {
        Family f = family(ALL_RIGHTS);
        JsonNode t = readText(f.token(), IMAGE, f.member());
        String id = read(sign(f.token(), t, List.of(new Item(Ids.newId(), f.member(), "yes")))).path("signatures").get(0)
                .path("id").asString();

        String ivan = familySession("ivan", DRAGO);
        problem(text(ivan, IMAGE, f.member()), 404, "not-found");
        problem(text(ivan, IMAGE_DRAGO, f.member()), 404, "not-found");
        problem(sign(ivan, t, List.of(new Item(Ids.newId(), SeedData.person("drago", "noa"), "yes"))), 404, "not-found");
        problem(app("GET", "/v1/family/signatures/" + id + "/copy", ivan, null), 404, "not-found");
        // The same signature id from Drago is a conflict at most, never the other group's row.
        JsonNode noa = readText(ivan, IMAGE_DRAGO, SeedData.person("drago", "noa"));
        HttpResponse<String> clash = sign(ivan, noa, List.of(new Item(UUID.fromString(id), SeedData.person("drago", "noa"), "yes")));
        assertThat(clash.statusCode()).as(clash.body()).isIn(200, 409);
        assertThat(clash.body()).doesNotContain(f.member().toString());
        assertThat(asOwner(DRAGO, "select count(*) from groups.signature where member_id = '" + f.member() + "'")).isEqualTo("0");

        String tomas = session("tomas", DRAGO);
        problem(get("/v1/kraal/signatures/" + id + "/copy", tomas), 404, "not-found");
        problem(get("/v1/kraal/document-types/" + IMAGE + "/versions", tomas), 404, "not-found");
        problem(publish(tomas, IMAGE, Ids.newId(), "[{\"language\":\"es-ES\",\"guardian\":\"T\",\"adult\":\"T\",\"onBehalf\":\"T\"}]"),
                404, "not-found");
        assertThat(read(get("/v1/kraal/document-types/" + IMAGE_DRAGO + "/versions", tomas)).toString()).doesNotContain(IMAGE_TEXT.toString());
        // And Brezo does not see Drago's.
        problem(get("/v1/kraal/signatures/" + NOA_IMAGE + "/copy", session("marta", BREZO)), 404, "not-found");
        problem(app("GET", "/v1/family/signatures/" + NOA_IMAGE + "/copy", f.token(), null), 404, "not-found");
    }

    @Test
    void the_kraal_operations_need_their_position_and_nobody_in_the_kraal_signs() throws Exception {
        // The texts are read by anyone in the kraal who sees a roster (they hold no personal data); only the
        // secretary and the group coordination publish them. The treasurer does neither.
        String elena = session("elena", BREZO);
        problem(get("/v1/kraal/document-types/" + IMAGE + "/versions", elena), 403, "forbidden");
        for (String who : List.of("elena", "raul", "irene")) {
            String token = session(who, BREZO);
            if (!who.equals("elena")) {
                assertThat(get("/v1/kraal/document-types/" + IMAGE + "/versions", token).statusCode()).isEqualTo(200);
            }
            problem(publish(token, IMAGE, Ids.newId(), "[{\"language\":\"es-ES\",\"guardian\":\"T\",\"adult\":\"T\",\"onBehalf\":\"T\"}]"),
                    403, "forbidden");
        }
        assertThat(get("/v1/kraal/document-types/" + IMAGE + "/versions", session("marta", BREZO)).statusCode()).isEqualTo(200);
        // Irene sees Lucía in the kraal, but a kraal session that is not her family cannot sign for her.
        String irene = session("irene", BREZO);
        problem(text(irene, IMAGE, SeedData.person("brezo", "lucia")), 404, "not-found");
        JsonNode t = readText(familySession("ana", BREZO), IMAGE, SeedData.person("brezo", "lucia"));
        problem(sign(irene, t, List.of(new Item(Ids.newId(), SeedData.person("brezo", "lucia"), "no"))), 404, "not-found");
        assertThat(asOwner(BREZO, "select answer from groups.signature where member_id = '" + SeedData.person("brezo", "lucia")
                + "' and document_type_id = '" + IMAGE + "' order by signed_at desc limit 1")).isEqualTo("yes");
    }

    @Test
    void without_a_session_every_operation_is_refused() throws Exception {
        UUID x = Ids.newId();
        List<HttpResponse<String>> calls = new ArrayList<>();
        calls.add(app("GET", "/v1/family/documents/" + IMAGE + "/text?memberId=" + x, null, null));
        calls.add(app("POST", "/v1/family/signatures", null, "{}"));
        calls.add(app("GET", "/v1/family/signatures/" + x + "/copy", null, null));
        calls.add(get("/v1/kraal/document-types/" + IMAGE + "/versions", null));
        calls.add(submit("POST", "/v1/kraal/document-types/" + IMAGE + "/versions", null, "{}"));
        calls.add(get("/v1/kraal/signatures/" + x + "/copy", null));
        for (HttpResponse<String> r : calls) {
            problem(r, 401, "unauthenticated");
        }
    }
}
