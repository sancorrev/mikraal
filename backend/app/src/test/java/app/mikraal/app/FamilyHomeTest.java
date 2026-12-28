package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Tuple;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.TestSetup;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.clock.AdjustableClock;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.pending.PendingProvider;
import app.mikraal.platform.testing.TestDatabase;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Package 09, first part: the home of the family app. The pending items are computed from the real state, so every
 * test acts through the API (deliver, sign, review) and reads the home again. New families only (registered by the
 * secretary in Brezo's troop and linked to new accounts), except where it reads the seed. Made-up data only.
 */
class FamilyHomeTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final UUID BREZO = SeedData.group("brezo");
    static final UUID DRAGO = SeedData.group("drago");
    static final UUID TROOP = SeedData.section("brezo", "troop");
    static final ZoneId MADRID = ZoneId.of("Europe/Madrid");
    static final String ALL_RIGHTS = "[\"view\",\"documents\",\"sign\",\"pay\",\"notices\",\"pickup\"]";
    static final UUID HEALTH_CARD = type("health-card");
    static final UUID IDENTITY = type("identity-document");
    static final UUID IMAGE = type("image-rights");
    static final UUID RULES = type("group-rules");
    static final UUID SEED_PERIOD = SeedData.groupNode("brezo").list("update_periods").get(0).id("id");
    static final String UNCHANGED = "{\"data\":\"unchanged\",\"guardians\":\"unchanged\",\"documents\":\"unchanged\",\"health\":\"changed\"}";

    @Autowired
    Clock clock;

    @Autowired
    Permissions permissions;

    @Autowired
    TestSetup.TestPendingProvider testProvider;

    /**
     * Each test starts with no update period open in Brezo besides the seed's (cubs): other test classes open periods
     * for every section, which would add «data to confirm» items to the new families of these tests.
     */
    @BeforeEach
    void closeOpenPeriods() throws Exception {
        String pablo = session("pablo", BREZO);
        HttpResponse<String> r = submit("GET", "/v1/kraal/update-periods", pablo, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        for (JsonNode p : read(r).path("updatePeriods")) {
            if (p.path("open").asBoolean() && !p.path("id").asString().equals(SEED_PERIOD.toString())) {
                assertThat(submit("POST", "/v1/kraal/update-periods/" + p.path("id").asString() + "/close", pablo, null)
                        .statusCode()).isEqualTo(200);
            }
        }
    }

    @AfterEach
    void reset() {
        ((AdjustableClock) clock).reset();
        testProvider.reset();
    }

    static UUID type(String key) {
        return SeedData.groupNode("brezo").list("document_types").stream().filter(t -> t.text("key").equals(key))
                .findFirst().orElseThrow().id("id");
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    record Account(String subject, String email, String token) {
    }

    /** Two guardians (each with their own account) of one or more children of Brezo's troop. */
    record Family(String mother, String father, List<UUID> children, String surnames) {
    }

    static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    HttpResponse<String> app(String method, String path, String token, String json, String... headers) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .method(method, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json))
                .header("Content-Type", "application/json");
        boolean version = false;
        for (int i = 0; i < headers.length; i += 2) {
            b.header(headers[i], headers[i + 1]);
            version |= headers[i].equals("Mikraal-App");
        }
        if (!version) {
            b.header("Mikraal-App", "1.0.0");
        }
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

    Account newAccount() throws Exception {
        String subject = UUID.randomUUID().toString();
        String email = "home-" + subject.substring(0, 8) + "@example.com";
        String token = Tokens.with(subject, sid(), Map.of("email", email, "email_verified", true));
        HttpResponse<String> r = submit("POST", "/v1/accounts", token,
                "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return new Account(subject, email, token);
    }

    /** Invites the account to the person and it accepts; returns a session in Brezo. */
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

    /**
     * The secretary registers {@code children} children of the troop with the same two guardians: the mother with every
     * right and the father with {@code fatherRights}. Each guardian gets an account.
     */
    Family family(int children, String fatherRights) throws Exception {
        return family(children, fatherRights, TROOP);
    }

    Family family(int children, String fatherRights, UUID section) throws Exception {
        UUID mother = Ids.newId();
        UUID father = Ids.newId();
        String surnames = "Inicio " + mother.toString().substring(24);
        List<UUID> ids = new ArrayList<>();
        String[] names = {"Alba", "Bruno", "Celia"};
        for (int i = 0; i < children; i++) {
            UUID member = Ids.newId();
            String body = "{\"id\":\"" + member + "\",\"name\":\"" + names[i] + "\",\"surnames\":\"" + surnames
                    + "\",\"birthDate\":\"2014-0" + (i + 2) + "-10\",\"sectionId\":\"" + section + "\",\"guardians\":[{\"id\":\""
                    + mother + "\",\"name\":\"Madre\",\"surnames\":\"" + surnames + "\",\"relationship\":\"mother\",\"rights\":"
                    + ALL_RIGHTS + "},{\"id\":\"" + father + "\",\"name\":\"Padre\",\"surnames\":\"" + surnames
                    + "\",\"relationship\":\"father\",\"rights\":" + fatherRights + "}]}";
            HttpResponse<String> r = submit("POST", "/v1/kraal/members", session("pablo", BREZO), body);
            assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
            ids.add(member);
        }
        return new Family(link(mother, newAccount()), link(father, newAccount()), ids, surnames);
    }

    JsonNode home(String token) throws Exception {
        return home(token, null);
    }

    JsonNode home(String token, UUID member) throws Exception {
        HttpResponse<String> r = app("GET", "/v1/family/home" + (member == null ? "" : "?memberId=" + member), token, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    static List<JsonNode> items(JsonNode home) {
        List<JsonNode> r = new ArrayList<>();
        home.path("pending").path("items").forEach(r::add);
        return r;
    }

    static List<JsonNode> hands(JsonNode home) {
        List<JsonNode> r = new ArrayList<>();
        home.path("inGroupHands").forEach(r::add);
        return r;
    }

    /** The pending row of that kind about that reference, or null. */
    static JsonNode item(JsonNode home, String kind, UUID reference) {
        return items(home).stream().filter(i -> i.path("kind").asString().equals(kind)
                && i.path("reference").path("id").asString().equals(String.valueOf(reference))).findFirst().orElse(null);
    }

    static List<String> memberIds(JsonNode item) {
        List<String> r = new ArrayList<>();
        item.path("members").forEach(m -> r.add(m.path("id").asString()));
        return r;
    }

    static String kinds(JsonNode home) {
        return items(home).stream().map(i -> i.path("kind").asString() + ":" + i.path("reference").path("name").asString())
                .collect(Collectors.joining(", "));
    }

    void sign(String token, UUID type, List<UUID> members, String answer) throws Exception {
        HttpResponse<String> t = app("GET", "/v1/family/documents/" + type + "/text?memberId=" + members.get(0), token, null);
        assertThat(t.statusCode()).as(t.body()).isEqualTo(200);
        JsonNode text = read(t);
        String list = members.stream().map(m -> "{\"id\":\"" + Ids.newId() + "\",\"memberId\":\"" + m + "\""
                + (answer == null ? "" : ",\"answer\":\"" + answer + "\"") + "}").collect(Collectors.joining(","));
        HttpResponse<String> r = app("POST", "/v1/family/signatures", token, "{\"versionId\":\"" + text.path("versionId").asString()
                + "\",\"language\":\"" + text.path("language").asString() + "\",\"wording\":\"" + text.path("wording").asString()
                + "\",\"sha256\":\"" + text.path("sha256").asString() + "\",\"items\":[" + list + "]}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
    }

    static byte[] pdf() {
        return "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);
    }

    /** Uploads a one-page PDF and delivers it as the health card; returns the change request. */
    UUID deliverHealthCard(String token, UUID member, LocalDate expiresOn) throws Exception {
        UUID file = Ids.newId();
        byte[] bytes = pdf();
        HttpResponse<String> u = app("POST", "/v1/family/files", token, "{\"id\":\"" + file + "\",\"memberId\":\"" + member
                + "\",\"documentTypeId\":\"" + HEALTH_CARD + "\",\"mimeType\":\"application/pdf\",\"size\":" + bytes.length
                + ",\"name\":\"tarjeta.pdf\"}");
        assertThat(u.statusCode()).as(u.body()).isEqualTo(200);
        JsonNode upload = read(u);
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(upload.path("uploadUrl").asString()))
                .PUT(HttpRequest.BodyPublishers.ofByteArray(bytes));
        upload.path("headers").properties().forEach(e -> b.header(e.getKey(), e.getValue().asString()));
        assertThat(http.send(b.build(), HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(200);
        UUID request = Ids.newId();
        HttpResponse<String> r = app("POST", "/v1/family/change-requests", token, "{\"id\":\"" + request + "\",\"memberId\":\""
                + member + "\",\"documentTypeId\":\"" + HEALTH_CARD + "\",\"fileIds\":[\"" + file + "\"],\"expiresOn\":\""
                + expiresOn + "\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return request;
    }

    void requestIdentityDocument(List<UUID> members) throws Exception {
        String ids = members.stream().map(m -> "\"" + m + "\"").collect(Collectors.joining(","));
        HttpResponse<String> r = submit("POST", "/v1/kraal/document-requests", session("pablo", BREZO),
                "{\"id\":\"" + Ids.newId() + "\",\"documentTypeId\":\"" + IDENTITY + "\",\"memberIds\":[" + ids + "]}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
    }

    LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), MADRID);
    }

    // --- Criteria ---------------------------------------------------------------------------------------------

    @Test
    void signing_a_document_removes_it_from_the_list_also_in_the_other_guardians_app() throws Exception {
        Family f = family(2, ALL_RIGHTS);
        JsonNode before = home(f.mother());
        JsonNode rules = item(before, "signature-pending", RULES);
        assertThat(rules).as(kinds(before)).isNotNull();
        // Two children with the same text make one row, the names in order.
        assertThat(memberIds(rules)).containsExactly(f.children().get(0).toString(), f.children().get(1).toString());
        assertThat(rules.path("members").get(0).path("name").asString()).isEqualTo("Alba");
        assertThat(rules.path("target").path("screen").asString()).isEqualTo("signature");
        assertThat(rules.path("target").path("referenceId").asString()).isEqualTo(RULES.toString());
        int total = before.path("pending").path("total").asInt();

        // The father signs for the first child: in the mother's app only the second one is left.
        sign(f.father(), RULES, List.of(f.children().get(0)), null);
        JsonNode after = home(f.mother());
        assertThat(memberIds(item(after, "signature-pending", RULES))).containsExactly(f.children().get(1).toString());
        assertThat(after.path("pending").path("total").asInt()).isEqualTo(total);

        // The mother signs for the second one: the row is gone for both, with no manual refresh of anything.
        sign(f.mother(), RULES, List.of(f.children().get(1)), null);
        assertThat(item(home(f.mother()), "signature-pending", RULES)).isNull();
        assertThat(item(home(f.father()), "signature-pending", RULES)).isNull();
        assertThat(home(f.father()).path("pending").path("total").asInt()).isEqualTo(total - 1);

        // A consent answered «no» is answered: it is not pending either.
        sign(f.father(), IMAGE, f.children(), "no");
        assertThat(item(home(f.mother()), "signature-pending", IMAGE)).isNull();
    }

    @Test
    void under_review_never_counts_as_pending_and_a_rejection_comes_back_as_pending() throws Exception {
        Family f = family(1, ALL_RIGHTS);
        UUID child = f.children().get(0);
        JsonNode before = home(f.mother());
        JsonNode card = item(before, "document-missing", HEALTH_CARD);
        assertThat(card).as(kinds(before)).isNotNull();
        assertThat(card.path("mandatory").asBoolean()).isTrue();
        assertThat(card.path("target").path("screen").asString()).isEqualTo("document");
        assertThat(hands(before)).isEmpty();

        UUID request = deliverHealthCard(f.mother(), child, today().plusYears(1));
        JsonNode sent = home(f.father());
        assertThat(item(sent, "document-missing", HEALTH_CARD)).isNull();
        assertThat(sent.path("pending").path("total").asInt()).isEqualTo(before.path("pending").path("total").asInt() - 1);
        JsonNode review = hands(sent).stream().filter(h -> h.path("kind").asString().equals("document-in-review")).findFirst()
                .orElseThrow();
        assertThat(review.path("reference").path("name").asString()).isEqualTo("Tarjeta sanitaria");
        assertThat(review.path("members").get(0).path("id").asString()).isEqualTo(child.toString());
        assertThat(review.path("since").asString()).isNotEmpty();

        // A data change under review is in the group's hands too, and not pending.
        HttpResponse<String> data = app("POST", "/v1/family/children/" + child + "/data-change-requests", f.mother(),
                "{\"id\":\"" + Ids.newId() + "\",\"fields\":[\"phone\"],\"before\":{},\"value\":{\"phone\":\"600 000 111\"}}");
        assertThat(data.statusCode()).as(data.body()).isEqualTo(200);
        JsonNode withData = home(f.mother());
        assertThat(hands(withData)).extracting(h -> h.path("kind").asString())
                .contains("document-in-review", "data-change-in-review");
        assertThat(withData.path("pending").path("total").asInt()).isEqualTo(sent.path("pending").path("total").asInt());
        assertThat(withData.toString()).doesNotContain("600 000 111");

        // The kraal rejects it: it comes back as pending, «rejected», since the decision.
        HttpResponse<String> rejected = submit("POST", "/v1/kraal/change-requests/" + request + "/reject", session("irene", BREZO),
                "{\"familyMessage\":\"No se lee bien\"}");
        assertThat(rejected.statusCode()).as(rejected.body()).isEqualTo(200);
        JsonNode back = home(f.mother());
        JsonNode again = item(back, "document-rejected", HEALTH_CARD);
        assertThat(again).as(kinds(back)).isNotNull();
        assertThat(again.path("since").asString()).isNotEmpty();
        assertThat(back.toString()).doesNotContain("No se lee bien");
        assertThat(hands(back)).extracting(h -> h.path("kind").asString()).doesNotContain("document-in-review");
    }

    @Test
    void health_changes_under_review_carry_no_detail() throws Exception {
        Family f = family(1, "[\"documents\"]");
        UUID child = f.children().get(0);
        String path = "/v1/family/children/" + child + "/health";
        JsonNode d = read(app("GET", path, f.mother(), null)).path("declaration");
        HttpResponse<String> sent = app("POST", path + "/change-requests", f.mother(), "{\"id\":\"" + Ids.newId() + "\",\"content\":"
                + "{\"allergies\":{\"answer\":\"yes\",\"items\":[{\"what\":\"Saludinicio\",\"reaction\":\"Ronchas\",\"action\":\"Avisar\"}]},"
                + "\"medication\":{\"answer\":\"no\",\"items\":[]},\"diet\":{\"answer\":\"no\"},\"conditions\":{\"answer\":\"unanswered\"},"
                + "\"observations\":{\"answer\":\"no\"},\"emergencyContacts\":[]},\"declaration\":{\"version\":\""
                + d.path("version").asString() + "\",\"language\":\"" + d.path("language").asString() + "\",\"wording\":\""
                + d.path("wording").asString() + "\",\"sha256\":\"" + d.path("sha256").asString() + "\"}}");
        assertThat(sent.statusCode()).as(sent.body()).isEqualTo(200);

        JsonNode home = home(f.mother());
        JsonNode health = hands(home).stream().filter(h -> h.path("kind").asString().equals("health-in-review")).findFirst()
                .orElseThrow();
        assertThat(health.has("reference")).isFalse();
        assertThat(health.path("target").path("screen").asString()).isEqualTo("health");
        assertThat(health.path("members").get(0).path("id").asString()).isEqualTo(child.toString());
        String body = home.toString().toLowerCase();
        for (String word : List.of("saludinicio", "ronchas", "allerg", "medic", "diet", "condition", "content", "declaration")) {
            assertThat(body).doesNotContain(word);
        }
        // The father cannot see the health record: he is not even told that there is a change.
        assertThat(hands(home(f.father()))).extracting(h -> h.path("kind").asString()).doesNotContain("health-in-review");
    }

    @Test
    void a_draft_without_a_name_yet_is_shown_without_it() throws Exception {
        Account a = newAccount();
        UUID id = Ids.newId();
        HttpResponse<String> r = app("POST", "/v1/family/enrollments", a.token(),
                "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO + "\",\"forWhom\":\"child\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        JsonNode row = item(home(a.token()), "enrollment-draft", id);
        assertThat(row).isNotNull();
        assertThat(row.path("members").size()).isEqualTo(1);
        assertThat(row.path("members").get(0).has("name")).isFalse();
    }

    @Test
    void the_order_is_overdue_then_deadline_then_mandatory_then_age() throws Exception {
        Family f = family(1, ALL_RIGHTS);
        UUID child = f.children().get(0);
        requestIdentityDocument(List.of(child));
        // An approved health card expiring in ten days, and then the clock moves past it.
        UUID request = deliverHealthCard(f.mother(), child, today().plusDays(10));
        HttpResponse<String> ok = submit("POST", "/v1/kraal/change-requests/" + request + "/approve", session("irene", BREZO), null);
        assertThat(ok.statusCode()).as(ok.body()).isEqualTo(200);
        assertThat(item(home(f.mother()), "document-expired", HEALTH_CARD)).isNull();
        ((AdjustableClock) clock).set(clock.instant().plus(Duration.ofDays(11)));

        JsonNode home = home(f.mother());
        List<JsonNode> items = items(home);
        assertThat(items).extracting(i -> i.path("kind").asString() + ":" + i.path("reference").path("id").asString())
                .as(kinds(home))
                .containsExactly("document-expired:" + HEALTH_CARD, "signature-pending:" + IMAGE, "signature-pending:" + RULES,
                        "document-missing:" + IDENTITY);
        JsonNode expired = items.get(0);
        assertThat(expired.path("overdue").asBoolean()).isTrue();
        assertThat(expired.path("deadline").asString()).isEqualTo(today().minusDays(1).toString());
        assertThat(items.get(3).path("mandatory").asBoolean()).isFalse();
        assertThat(home.path("upToDate").asBoolean()).isFalse();
    }

    @Test
    void a_guardian_without_the_pay_right_sees_no_payments_and_each_right_shows_its_own() throws Exception {
        // The father can only view: no documents, no signing, no paying.
        Family f = family(2, "[\"view\"]");
        // A provider of a later package (payments) that, by mistake, does not filter by the right itself.
        f.children().forEach(c -> testProvider.payments.add(new PendingProvider.Member(c, "Alba", false)));
        JsonNode mother = home(f.mother());
        assertThat(kinds(mother)).contains("payment:", "signature-pending:", "document-missing:");
        JsonNode father = home(f.father());
        assertThat(items(father)).as(kinds(father)).isEmpty();
        assertThat(father.path("pending").path("total").asInt()).isZero();
        // He sees what is in the group's hands (view), but never «up to date» — he simply has nothing to do.
        deliverHealthCard(f.mother(), f.children().get(0), today().plusYears(1));
        assertThat(hands(home(f.father()))).extracting(h -> h.path("kind").asString()).contains("document-in-review");
        assertThat(home(f.father()).path("upToDate").asBoolean()).isTrue();
    }

    @Test
    void without_any_right_on_a_child_nothing_about_it_is_shown_but_the_name_in_the_selector() throws Exception {
        Family f = family(1, "[]");
        deliverHealthCard(f.mother(), f.children().get(0), today().plusYears(1));
        JsonNode father = home(f.father());
        assertThat(items(father)).isEmpty();
        assertThat(hands(father)).isEmpty();
        assertThat(father.path("people").size()).isEqualTo(1);
        assertThat(father.path("showSelector").asBoolean()).isFalse();
    }

    @Test
    void with_a_provider_down_the_rest_loads_and_it_never_says_up_to_date() throws Exception {
        Family f = family(1, ALL_RIGHTS);
        JsonNode whole = home(f.mother());
        assertThat(whole.path("complete").asBoolean()).isTrue();
        assertThat(whole.path("unavailable").size()).isZero();
        testProvider.fail = true;
        JsonNode partial = home(f.mother());
        assertThat(partial.path("complete").asBoolean()).isFalse();
        assertThat(partial.path("unavailable").get(0).asString()).isEqualTo("test");
        assertThat(partial.path("upToDate").asBoolean()).isFalse();
        assertThat(partial.path("pending").path("total").asInt()).isEqualTo(whole.path("pending").path("total").asInt());
        assertThat(partial.toString()).doesNotContain("forced failure").doesNotContain("Lucía");

        // Someone with nothing to do: «up to date» only while every provider answers.
        String marta = familySession("marta", BREZO);
        testProvider.fail = false;
        assertThat(home(marta).path("upToDate").asBoolean()).isTrue();
        testProvider.fail = true;
        JsonNode unknown = home(marta);
        assertThat(unknown.path("upToDate").asBoolean()).isFalse();
        assertThat(unknown.path("pending").path("total").asInt()).isZero();
    }

    @Test
    void each_row_leads_to_the_right_place_with_the_person_already_chosen() throws Exception {
        Family f = family(2, ALL_RIGHTS);
        requestIdentityDocument(List.of(f.children().get(1)));
        deliverHealthCard(f.mother(), f.children().get(0), today().plusYears(1));
        HttpResponse<String> data = app("POST", "/v1/family/children/" + f.children().get(1) + "/data-change-requests", f.mother(),
                "{\"id\":\"" + Ids.newId() + "\",\"fields\":[\"phone\"],\"before\":{},\"value\":{\"phone\":\"600 000 222\"}}");
        assertThat(data.statusCode()).isEqualTo(200);
        JsonNode home = home(f.mother());
        List<JsonNode> rows = new ArrayList<>(items(home));
        rows.addAll(hands(home));
        assertThat(rows).hasSizeGreaterThanOrEqualTo(5);
        for (JsonNode row : rows) {
            JsonNode t = row.path("target");
            assertThat(t.path("memberIds").size()).as(row.toString()).isEqualTo(row.path("members").size());
            for (JsonNode m : t.path("memberIds")) {
                assertThat(f.children()).contains(UUID.fromString(m.asString()));
                assertThat(app("GET", path(t, m.asString()), f.mother(), null).statusCode()).as(row.toString()).isEqualTo(200);
            }
        }
        // Sofía (holder of her own record, seed): her rows lead to the /me routes.
        String sofia = familySession("sofia", BREZO);
        JsonNode own = home(sofia);
        List<JsonNode> mine = new ArrayList<>(items(own));
        mine.addAll(hands(own));
        assertThat(mine).isNotEmpty();
        for (JsonNode row : mine) {
            assertThat(row.path("target").path("forMe").asBoolean()).as(row.toString()).isTrue();
            assertThat(row.path("members").get(0).path("isMe").asBoolean()).isTrue();
            assertThat(app("GET", mePath(row.path("target")), sofia, null).statusCode()).as(row.toString()).isEqualTo(200);
        }
        assertThat(own.path("people").get(0).path("isMe").asBoolean()).isTrue();
    }

    static String path(JsonNode t, String member) {
        String ref = t.path("referenceId").asString();
        return switch (t.path("screen").asString()) {
            case "document" -> "/v1/family/children/" + member + "/documents/" + ref;
            case "signature" -> "/v1/family/documents/" + ref + "/text?memberId=" + member;
            case "health" -> "/v1/family/children/" + member + "/health";
            case "data-change" -> "/v1/family/children/" + member + "/data-change-requests";
            case "update-period" -> "/v1/family/update-periods";
            default -> throw new AssertionError("Unknown screen " + t);
        };
    }

    static String mePath(JsonNode t) {
        String ref = t.path("referenceId").asString();
        String me = t.path("memberIds").get(0).asString();
        return switch (t.path("screen").asString()) {
            case "document" -> "/v1/family/me/documents/" + ref;
            case "signature" -> "/v1/family/documents/" + ref + "/text?memberId=" + me;
            case "health" -> "/v1/family/me/health";
            case "data-change" -> "/v1/family/me/data-change-requests";
            case "update-period" -> "/v1/family/update-periods";
            default -> throw new AssertionError("Unknown screen " + t);
        };
    }

    @Test
    void the_selector_filters_by_one_person_and_only_appears_with_more_than_one() throws Exception {
        Family two = family(2, ALL_RIGHTS);
        JsonNode all = home(two.mother());
        assertThat(all.path("showSelector").asBoolean()).isTrue();
        assertThat(all.path("people")).extracting(p -> p.path("name").asString()).containsExactly("Alba", "Bruno");
        assertThat(all.path("selectedMemberId").isMissingNode() || all.path("selectedMemberId").isNull()).isTrue();
        // «Hola, Ana»: the account's name (a new account without one gets none).
        assertThat(home(familySession("ana", BREZO)).path("greetingName").asString()).isEqualTo("Ana");
        assertThat(all.path("group").path("name").asString()).isEqualTo("Grupo Scout Brezo 214");

        UUID bruno = two.children().get(1);
        JsonNode one = home(two.mother(), bruno);
        assertThat(one.path("selectedMemberId").asString()).isEqualTo(bruno.toString());
        assertThat(items(one)).isNotEmpty().allSatisfy(i -> assertThat(memberIds(i)).containsExactly(bruno.toString()));
        // Someone who is not one of the selector's people answers like one that does not exist.
        problem(app("GET", "/v1/family/home?memberId=" + SeedData.person("brezo", "lucia"), two.mother(), null), 404, "not-found");
        problem(app("GET", "/v1/family/home?memberId=not-a-uuid", two.mother(), null), 400, "invalid-request");

        assertThat(home(family(1, ALL_RIGHTS).mother()).path("showSelector").asBoolean()).isFalse();
    }

    @Test
    void an_enrollment_draft_is_pending_only_for_who_started_it_and_shows_without_a_group() throws Exception {
        Account a = newAccount();
        UUID id = Ids.newId();
        String draft = "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO + "\",\"forWhom\":\"child\",\"member\":{\"name\":\"Iker\","
                + "\"surnames\":\"Borrador Inventado\",\"birthDate\":\"2014-05-05\"},\"guardians\":[{\"name\":\"Madre\","
                + "\"surnames\":\"Borrador Inventado\",\"relationship\":\"mother\",\"isMe\":true}],\"emergencyContact\":"
                + "{\"name\":\"Abuela\",\"phone\":\"+34 600 000 000\"}}";
        assertThat(app("POST", "/v1/family/enrollments", a.token(), draft).statusCode()).isEqualTo(200);
        JsonNode home = home(a.token());
        assertThat(home.path("group").isMissingNode() || home.path("group").isNull()).isTrue();
        assertThat(home.path("people").size()).isZero();
        JsonNode row = item(home, "enrollment-draft", id);
        assertThat(row).as(kinds(home)).isNotNull();
        assertThat(row.path("reference").path("name").asString()).isEqualTo("Grupo Scout Brezo 214");
        assertThat(row.path("members").get(0).path("name").asString()).isEqualTo("Iker");
        assertThat(row.path("target").path("screen").asString()).isEqualTo("enrollment");
        assertThat(app("GET", "/v1/family/enrollments/" + row.path("target").path("referenceId").asString(), a.token(), null)
                .statusCode()).isEqualTo(200);
        // Nobody else sees it.
        assertThat(home(familySession("ana", BREZO)).toString()).doesNotContain(id.toString());

        assertThat(app("POST", "/v1/family/enrollments/" + id + "/submit", a.token(), null).statusCode()).isEqualTo(200);
        JsonNode sent = home(a.token());
        assertThat(item(sent, "enrollment-draft", id)).isNull();
        assertThat(hands(sent)).extracting(h -> h.path("kind").asString() + ":" + h.path("reference").path("id").asString())
                .containsExactly("enrollment-in-review:" + id);
        assertThat(sent.path("upToDate").asBoolean()).isTrue();
    }

    @Test
    void another_group_never_sees_anything_of_a_family() throws Exception {
        Family f = family(2, ALL_RIGHTS);
        deliverHealthCard(f.mother(), f.children().get(0), today().plusYears(1));
        // Iván, guardian in Drago: his home has nothing of Brezo and asking for a Brezo child answers like a missing one.
        String ivan = familySession("ivan", DRAGO);
        JsonNode drago = home(ivan);
        String body = drago.toString();
        assertThat(body).doesNotContain(f.children().get(0).toString()).doesNotContain(f.children().get(1).toString())
                .doesNotContain(f.surnames()).doesNotContain(SeedData.person("brezo", "lucia").toString())
                .doesNotContain(SeedData.person("brezo", "mario").toString()).doesNotContain("Brezo");
        assertThat(drago.path("group").path("id").asString()).isEqualTo(DRAGO.toString());
        for (JsonNode p : drago.path("people")) {
            assertThat(p.path("id").asString()).isEqualTo(SeedData.person("drago", "noa").toString());
        }
        problem(app("GET", "/v1/family/home?memberId=" + f.children().get(0), ivan, null), 404, "not-found");
        // And the other way round: Ana in Brezo never sees Noa.
        assertThat(home(familySession("ana", BREZO)).toString()).doesNotContain(SeedData.person("drago", "noa").toString());
    }

    @Test
    void two_groups_at_once_never_mix() throws Exception {
        // The homes of two families of two groups, many times on the same few server threads and connections.
        Family f = family(2, ALL_RIGHTS);
        deliverHealthCard(f.mother(), f.children().get(0), today().plusYears(1));
        String ivan = familySession("ivan", DRAGO);
        JsonNode brezo = withoutTime(home(f.mother()));
        JsonNode drago = withoutTime(home(ivan));
        assertThat(brezo.path("group").path("id").asString()).isEqualTo(BREZO.toString());
        assertThat(drago.path("group").path("id").asString()).isEqualTo(DRAGO.toString());
        try (ExecutorService pool = Executors.newFixedThreadPool(16)) {
            List<Future<JsonNode>> homes = new ArrayList<>();
            for (int i = 0; i < 200; i++) {
                String token = i % 2 == 0 ? f.mother() : ivan;
                homes.add(pool.submit(() -> withoutTime(home(token))));
            }
            for (int i = 0; i < homes.size(); i++) {
                assertThat(homes.get(i).get()).isEqualTo(i % 2 == 0 ? brezo : drago);
            }
        }
    }

    // --- The state of the documents in the list of children (screen 20) ------------------------------------------

    /** Not the troop: other tests count who is in it. */
    static final UUID CUBS = SeedData.section("brezo", "cubs");

    /** The home's pending items that are documents to deliver or sign. */
    static final Set<String> OF_DOCUMENTS = Set.of("document-missing", "document-expired", "document-rejected", "signature-pending");

    JsonNode children(String token) throws Exception {
        HttpResponse<String> r = app("GET", "/v1/family/children", token, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    /**
     * The numbers of each child, by child: «up to date/total/yours». Each one is compared with that child's list of
     * documents and with what the home says that this same person has pending about them.
     */
    Map<String, String> counts(String token) throws Exception {
        JsonNode list = children(token);
        assertThat(list.path("unavailable")).isEmpty();
        Map<String, String> r = new LinkedHashMap<>();
        for (JsonNode child : list.path("children")) {
            JsonNode n = child.path("documents");
            String id = child.path("id").asString();
            if (n.isMissingNode()) {
                r.put(id, "-");
                continue;
            }
            HttpResponse<String> documents = app("GET", "/v1/family/children/" + id + "/documents", token, null);
            assertThat(documents.statusCode()).as(documents.body()).isEqualTo(200);
            assertThat(n.path("upToDate").asInt()).isEqualTo(read(documents).path("upToDate").asInt());
            assertThat(n.path("total").asInt()).isEqualTo(read(documents).path("total").asInt());
            assertThat(n.path("yours").asLong()).as(kinds(home(token))).isEqualTo(items(home(token)).stream()
                    .filter(i -> OF_DOCUMENTS.contains(i.path("kind").asString()) && memberIds(i).contains(id)).count());
            r.put(id, n.path("upToDate").asInt() + "/" + n.path("total").asInt() + "/" + n.path("yours").asInt());
        }
        return r;
    }

    @Test
    void each_child_says_the_same_as_their_documents_and_the_home_at_every_step() throws Exception {
        Family f = family(2, ALL_RIGHTS, CUBS);
        String first = f.children().get(0).toString();
        String second = f.children().get(1).toString();
        // Brezo asks everyone in the cubs for the health card, the rules and the images.
        assertThat(counts(f.mother())).isEqualTo(Map.of(first, "0/3/3", second, "0/3/3"));

        UUID request = deliverHealthCard(f.mother(), f.children().get(0), today().plusDays(10));
        assertThat(counts(f.father())).isEqualTo(Map.of(first, "0/3/2", second, "0/3/3"));
        assertThat(submit("POST", "/v1/kraal/change-requests/" + request + "/reject", session("marta", BREZO),
                "{\"familyMessage\":\"No se lee bien\"}").statusCode()).isEqualTo(200);
        assertThat(counts(f.father()).get(first)).isEqualTo("0/3/3");
        request = deliverHealthCard(f.mother(), f.children().get(0), today().plusDays(10));
        assertThat(submit("POST", "/v1/kraal/change-requests/" + request + "/approve", session("marta", BREZO), null).statusCode())
                .isEqualTo(200);
        assertThat(counts(f.mother()).get(first)).isEqualTo("1/3/2");
        sign(f.father(), RULES, f.children(), null);
        sign(f.father(), IMAGE, List.of(f.children().get(0)), "no");
        assertThat(counts(f.mother())).isEqualTo(Map.of(first, "3/3/0", second, "1/3/2"));

        // One more that the group requests, and the card expires.
        requestIdentityDocument(f.children());
        assertThat(counts(f.mother())).isEqualTo(Map.of(first, "3/4/1", second, "1/4/3"));
        ((AdjustableClock) clock).set(clock.instant().plus(Duration.ofDays(11)));
        assertThat(counts(f.mother()).get(first)).isEqualTo("2/4/2");
        // Delivered again: expired, but in the group's hands.
        deliverHealthCard(f.mother(), f.children().get(0), today().plusYears(1));
        assertThat(counts(f.mother()).get(first)).isEqualTo("2/4/1");
    }

    @Test
    void what_is_yours_depends_on_your_rights_and_without_viewing_the_record_nothing_is_said() throws Exception {
        Family f = family(1, "[\"view\"]", CUBS);
        UUID child = f.children().get(0);
        UUID father = UUID.fromString(sql("select g.guardian_id from groups.guardianship g join access.account_person a on a.person_id = g.guardian_id"
                + " where g.member_id = '" + child + "' and a.account_id = '" + accountOf(f.father()) + "'"));
        for (Map.Entry<String, String> right : Map.of("[\"view\"]", "0/3/0", "[\"view\",\"documents\"]", "0/3/1",
                "[\"view\",\"sign\"]", "0/3/2", "[]", "-", "[\"documents\",\"sign\"]", "-").entrySet()) {
            HttpResponse<String> changed = submit("PUT", "/v1/kraal/members/" + child + "/guardians/" + father + "/rights",
                    session("marta", BREZO), "{\"rights\":" + right.getKey() + ",\"reason\":\"Prueba\"}");
            assertThat(changed.statusCode()).as(changed.body()).isEqualTo(200);
            assertThat(counts(f.father()).values()).as(right.getKey()).containsExactly(right.getValue());
            assertThat(counts(f.mother()).values()).containsExactly("0/3/3");
            JsonNode seen = children(f.father()).path("children").get(0);
            assertThat(seen.path("name").asString()).isEqualTo("Alba");
            assertThat(seen.path("section").path("id").asString()).isEqualTo(CUBS.toString());
        }
    }

    static String sql(String query) throws Exception {
        try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement s = c.createStatement();
             ResultSet rs = s.executeQuery(query)) {
            assertThat(rs.next()).isTrue();
            return rs.getString(1);
        }
    }

    @Test
    void a_right_to_view_withdrawn_takes_the_numbers_away_at_once() throws Exception {
        Family f = family(1, ALL_RIGHTS, CUBS);
        permissions.withdraw(List.of(Tuple.of(FgaObject.account(accountOf(f.father())), Relations.CAN_VIEW,
                FgaObject.member(f.children().get(0)))));
        assertThat(counts(f.father()).values()).containsExactly("-");
    }

    @Test
    void if_it_cannot_be_worked_out_the_children_are_there_and_it_says_so() throws Exception {
        Family f = family(1, ALL_RIGHTS, CUBS);
        try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement s = c.createStatement()) {
            s.execute("revoke select on groups.change_request from groups_app");
            try {
                JsonNode list = children(f.mother());
                assertThat(list.path("unavailable").toString()).isEqualTo("[\"documents\"]");
                assertThat(list.path("children")).hasSize(1);
                assertThat(list.path("children").get(0).path("name").asString()).isEqualTo("Alba");
                assertThat(list.path("children").get(0).has("documents")).isFalse();
            } finally {
                s.execute("grant select on groups.change_request to groups_app");
            }
        }
        assertThat(counts(f.mother()).values()).containsExactly("0/3/3");
    }

    @Test
    void the_numbers_of_another_groups_children_are_never_told() throws Exception {
        Family f = family(1, ALL_RIGHTS, CUBS);
        Map<String, String> ivan = counts(familySession("ivan", DRAGO));
        assertThat(ivan.keySet()).containsExactly(SeedData.person("drago", "noa").toString());
        // Carmen is family in Brezo and has a position in Drago: there, no child of hers.
        assertThat(counts(familySession("carmen", BREZO)).keySet()).containsExactly(SeedData.person("brezo", "hugo").toString());
        assertThat(counts(familySession("carmen", DRAGO))).isEmpty();
        assertThat(counts(f.mother()).keySet()).containsExactly(f.children().get(0).toString());
        problem(app("GET", "/v1/family/children", null, null), 401, "unauthenticated");
    }

    static JsonNode withoutTime(JsonNode home) {
        ((ObjectNode) home).remove("generatedAt");
        return home;
    }

    @Test
    void a_right_withdrawn_is_noticed_in_the_next_home() throws Exception {
        Family f = family(1, ALL_RIGHTS);
        UUID child = f.children().get(0);
        assertThat(kinds(home(f.father()))).contains("signature-pending:", "document-missing:");
        // Only in OpenFGA, which is who decides: the row with his rights still says he has them.
        UUID father = accountOf(f.father());
        permissions.withdraw(List.of(Tuple.of(FgaObject.account(father), Relations.CAN_SIGN, FgaObject.member(child))));
        assertThat(kinds(home(f.father()))).contains("document-missing:").doesNotContain("signature-pending:");
        permissions.withdraw(List.of(Tuple.of(FgaObject.account(father), Relations.CAN_SUBMIT_DOCUMENTS, FgaObject.member(child))));
        assertThat(items(home(f.father()))).isEmpty();
        assertThat(kinds(home(f.mother()))).contains("signature-pending:", "document-missing:");
    }

    UUID accountOf(String token) throws Exception {
        HttpResponse<String> r = submit("GET", "/v1/test/context", token, null);
        return UUID.fromString(read(r).path("accountId").asString());
    }

    @Test
    void with_the_table_of_one_area_unreadable_only_that_area_is_missing() throws Exception {
        Family f = family(1, ALL_RIGHTS);
        JsonNode whole = home(f.mother());
        assertThat(whole.path("unavailable").size()).isZero();
        Map<String, String> tables = Map.of("health", "health_change_request", "data-changes", "member_data_change_request",
                "update-periods", "update_period", "enrollments", "application_inbox", "documents", "change_request");
        for (Map.Entry<String, String> t : tables.entrySet()) {
            try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement s = c.createStatement()) {
                s.execute("revoke select on groups." + t.getValue() + " from groups_app");
                try {
                    JsonNode home = home(f.mother());
                    assertThat(home.path("unavailable")).extracting(JsonNode::asString).as(t.getValue()).containsExactly(t.getKey());
                    assertThat(home.path("upToDate").asBoolean()).isFalse();
                    assertThat(home.path("people")).isEqualTo(whole.path("people"));
                    assertThat(home.path("group")).isEqualTo(whole.path("group"));
                    if (!t.getKey().equals("documents")) {
                        assertThat(home.path("pending")).isEqualTo(whole.path("pending"));
                    }
                } finally {
                    s.execute("grant select on groups." + t.getValue() + " to groups_app");
                }
            }
        }
        assertThat(home(f.mother()).path("complete").asBoolean()).isTrue();
    }

    @Test
    void who_can_use_the_home_and_who_cannot() throws Exception {
        // Without a session, refused; an old or missing app version, before anything else.
        problem(app("GET", "/v1/family/home", null, null), 401, "unauthenticated");
        problem(app("GET", "/v1/family/home", familySession("ana", BREZO), null, "Mikraal-App", "0.0.9"), 426,
                "app-version-unsupported");
        HttpRequest noVersion = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/v1/family/home"))
                .header("Authorization", "Bearer " + familySession("ana", BREZO)).GET().build();
        problem(http.send(noVersion, HttpResponse.BodyHandlers.ofString()), 400, "app-version-required");
        // A kraal person with no children: an empty home, not an error, and no one else's children.
        JsonNode marta = home(familySession("marta", BREZO));
        assertThat(marta.path("people").size()).isZero();
        assertThat(items(marta)).isEmpty();
        assertThat(hands(marta)).isEmpty();
    }

    @Test
    void p95_is_below_500_ms_with_3_children_and_20_pending() throws Exception {
        Family f = family(3, ALL_RIGHTS);
        requestIdentityDocument(f.children());
        // 3 children x (health card, identity document, image rights, group rules) = 12 real items, and 8 payments
        // from the test provider standing in for package 13.
        for (int i = 0; i < 8; i++) {
            testProvider.payments.add(new PendingProvider.Member(f.children().get(i % 3), "Alba", false));
        }
        JsonNode home = home(f.mother());
        int underlying = 0;
        for (JsonNode i : items(home)) {
            underlying += i.path("members").size();
        }
        assertThat(underlying).as(kinds(home)).isEqualTo(20);
        for (int i = 0; i < 5; i++) {
            home(f.mother());
        }
        List<Long> ms = new ArrayList<>();
        for (int i = 0; i < 40; i++) {
            long start = System.nanoTime();
            home(f.mother());
            ms.add((System.nanoTime() - start) / 1_000_000);
        }
        ms.sort(Long::compare);
        long p95 = ms.get((int) Math.ceil(ms.size() * 0.95) - 1);
        assertThat(p95).as("p95 in ms, all: %s", ms).isLessThan(500);
    }

    // --- Second part: data to confirm in an update period (package 08) -------------------------------------------

    UUID openPeriod(String sections, LocalDate deadline) throws Exception {
        UUID id = Ids.newId();
        HttpResponse<String> r = submit("POST", "/v1/kraal/update-periods", session("pablo", BREZO), "{\"id\":\"" + id
                + "\",\"sectionIds\":" + sections + ",\"deadline\":\"" + deadline + "\",\"message\":\"Revisad los datos\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return id;
    }

    HttpResponse<String> confirm(String token, UUID period, UUID member) throws Exception {
        return app("POST", "/v1/family/update-periods/" + period + "/confirm", token, "{\"id\":\"" + Ids.newId()
                + "\",\"confirmations\":[{\"memberId\":\"" + member + "\",\"blocks\":" + UNCHANGED + "}]}");
    }

    @Test
    void data_to_confirm_is_pending_for_who_can_answer_until_any_guardian_answers() throws Exception {
        // The father has view and sign but not documents: he cannot answer for them (S92), so it is not his pending.
        Family f = family(2, "[\"view\",\"sign\"]");
        LocalDate deadline = today().plusDays(10);
        UUID period = openPeriod("[\"" + TROOP + "\"]", deadline);

        JsonNode home = home(f.mother());
        JsonNode row = items(home).stream().filter(i -> i.path("kind").asString().equals("update-confirmation")).findFirst()
                .orElse(null);
        assertThat(row).as(kinds(home)).isNotNull();
        // One row for both children of the same period, with its deadline; mandatory, not overdue, no reference.
        assertThat(memberIds(row)).containsExactly(f.children().get(0).toString(), f.children().get(1).toString());
        assertThat(row.path("deadline").asString()).isEqualTo(deadline.toString());
        assertThat(row.path("mandatory").asBoolean()).isTrue();
        assertThat(row.path("overdue").asBoolean()).isFalse();
        assertThat(row.hasNonNull("reference")).isFalse();
        assertThat(row.path("target").path("screen").asString()).isEqualTo("update-period");
        assertThat(row.path("target").path("referenceId").asString()).isEqualTo(period.toString());
        assertThat(app("GET", path(row.path("target"), f.children().get(0).toString()), f.mother(), null).statusCode())
                .isEqualTo(200);
        // The deadline comes before items without one (overdue first, then the nearest deadline).
        assertThat(items(home).get(0).path("kind").asString()).isEqualTo("update-confirmation");
        assertThat(home.path("unavailable").size()).isZero();
        assertThat(items(home(f.father())).stream().map(i -> i.path("kind").asString())).doesNotContain("update-confirmation");

        // The mother answers for the first child: only the second one is left.
        HttpResponse<String> first = confirm(f.mother(), period, f.children().get(0));
        assertThat(first.statusCode()).as(first.body()).isEqualTo(200);
        JsonNode after = home(f.mother());
        JsonNode left = items(after).stream().filter(i -> i.path("kind").asString().equals("update-confirmation")).findFirst()
                .orElseThrow();
        assertThat(memberIds(left)).containsExactly(f.children().get(1).toString());
        // Filtered by the first child, nothing of the period.
        assertThat(items(home(f.mother(), f.children().get(0))).stream().map(i -> i.path("kind").asString()))
                .doesNotContain("update-confirmation");

        // A second period of every section is a row of its own; closing it removes it for everyone.
        UUID other = openPeriod("[]", today().plusDays(20));
        assertThat(items(home(f.mother())).stream().filter(i -> i.path("kind").asString().equals("update-confirmation")))
                .hasSize(2);
        assertThat(submit("POST", "/v1/kraal/update-periods/" + other + "/close", session("pablo", BREZO), null).statusCode())
                .isEqualTo(200);
        assertThat(confirm(f.mother(), period, f.children().get(1)).statusCode()).isEqualTo(200);
        assertThat(items(home(f.mother())).stream().map(i -> i.path("kind").asString())).doesNotContain("update-confirmation");
    }

    @Test
    void an_answer_by_the_other_guardian_removes_it_for_both() throws Exception {
        Family f = family(1, ALL_RIGHTS);
        UUID child = f.children().get(0);
        UUID period = openPeriod("[\"" + TROOP + "\"]", today().plusDays(5));
        assertThat(kinds(home(f.mother()))).contains("update-confirmation");
        assertThat(kinds(home(f.father()))).contains("update-confirmation");
        HttpResponse<String> r = confirm(f.father(), period, child);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(kinds(home(f.mother()))).doesNotContain("update-confirmation");
        assertThat(kinds(home(f.father()))).doesNotContain("update-confirmation");
        // Another group's family never sees Brezo's period.
        assertThat(home(familySession("ivan", DRAGO)).toString()).doesNotContain(period.toString());
    }
}
