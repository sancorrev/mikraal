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
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 04: finding a group, applying, and the kraal deciding. Every application is made by new accounts
 * registered in the test; whatever changes the group settings is restored after each test.
 */
class EnrollmentTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final UUID BREZO = SeedData.group("brezo");
    static final UUID DRAGO = SeedData.group("drago");
    static final UUID TROOP = SeedData.section("brezo", "troop");
    static final UUID CUBS = SeedData.section("brezo", "cubs");
    static final UUID SQUIRRELS = SeedData.section("brezo", "squirrels");
    static final UUID SEED_APPLICATION = SeedData.groupNode("brezo").list("enrollments").get(0).id("id");
    static final UUID SEED_APPLICATION_DRAGO = SeedData.groupNode("drago").list("enrollments").get(0).id("id");
    static final UUID SEED_REQUEST_BREZO = SeedData.groupNode("brezo").list("link_requests").get(0).id("id");
    static final UUID SEED_REQUEST_DRAGO = SeedData.groupNode("drago").list("link_requests").get(0).id("id");

    @Autowired
    Clock clock;

    @AfterEach
    void restoreSettings() throws Exception {
        asOwner(DRAGO, "update groups.scout_group set verified = true where id = '" + DRAGO + "'");
        HttpResponse<String> brezo = submit("PUT", "/v1/kraal/settings", session("marta", BREZO, true),
                "{\"visibility\":\"searchable\",\"enrollmentOpen\":true,\"capacities\":[{\"sectionId\":\"" + TROOP
                        + "\"},{\"sectionId\":\"" + CUBS + "\"}]}");
        assertThat(brezo.statusCode()).as(brezo.body()).isEqualTo(200);
        HttpResponse<String> drago = submit("PUT", "/v1/kraal/settings", session("tomas", DRAGO, true),
                "{\"visibility\":\"link_only\",\"enrollmentOpen\":true}");
        assertThat(drago.statusCode()).as(drago.body()).isEqualTo(200);
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    /** Family app request (with Mikraal-App). */
    HttpResponse<String> app(String method, String path, String token, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .method(method, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json))
                .header("Content-Type", "application/json").header("Mikraal-App", "1.0.0");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    String session(String key, UUID group, boolean secondFactor) throws Exception {
        String subject = SeedData.subject(key);
        String token = secondFactor ? Tokens.withSecondFactor(subject, sid()) : Tokens.of(subject, sid());
        HttpResponse<String> r = submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + group + "\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return token;
    }

    /** New adult with a mikraal account and a verified email, belonging to no group. */
    record Account(String subject, String email, String token) {
    }

    Account newAccount() throws Exception {
        String subject = UUID.randomUUID().toString();
        String email = "fam-" + subject.substring(0, 8) + "@example.com";
        String token = Tokens.with(subject, sid(), Map.of("email", email, "email_verified", true));
        HttpResponse<String> r = submit("POST", "/v1/accounts", token,
                "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return new Account(subject, email, token);
    }

    static String unique() {
        return "Inventada " + UUID.randomUUID().toString().substring(0, 6);
    }

    /** Draft for a son or daughter, with the applicant as mother and optionally a father with email. */
    static String childDraft(UUID id, UUID group, String linkCode, String name, String surnames, LocalDate birth,
                             String fatherEmail, String memberEmail) {
        String father = fatherEmail == null ? "" : ",{\"name\":\"Padre\",\"surnames\":\"" + surnames
                + "\",\"relationship\":\"father\",\"email\":\"" + fatherEmail + "\",\"isMe\":false}";
        return "{\"id\":\"" + id + "\",\"groupId\":\"" + group + "\"" + (linkCode == null ? "" : ",\"linkCode\":\"" + linkCode + "\"")
                + ",\"forWhom\":\"child\",\"member\":{\"name\":\"" + name + "\",\"surnames\":\"" + surnames + "\",\"birthDate\":\""
                + birth + "\"},\"guardians\":[{\"name\":\"Madre\",\"surnames\":\"" + surnames
                + "\",\"relationship\":\"mother\",\"isMe\":true}" + father + "],\"emergencyContact\":{\"name\":\"Abuela "
                + surnames + "\",\"phone\":\"+34 600 000 000\"}" + (memberEmail == null ? "" : ",\"memberEmail\":\"" + memberEmail + "\"")
                + "}";
    }

    static String selfDraft(UUID id, UUID group, String name, String surnames, LocalDate birth) {
        return "{\"id\":\"" + id + "\",\"groupId\":\"" + group + "\",\"forWhom\":\"self\",\"member\":{\"name\":\"" + name
                + "\",\"surnames\":\"" + surnames + "\",\"birthDate\":\"" + birth + "\"},\"guardians\":[],"
                + "\"emergencyContact\":{\"name\":\"Contacto " + surnames + "\",\"phone\":\"+34 600 000 001\"}}";
    }

    /** Saves and submits a child application to Brezo; returns its id. */
    UUID apply(Account a, String name, String surnames, LocalDate birth) throws Exception {
        UUID id = Ids.newId();
        HttpResponse<String> d = app("POST", "/v1/family/enrollments", a.token(), childDraft(id, BREZO, null, name, surnames, birth, null, null));
        assertThat(d.statusCode()).as(d.body()).isEqualTo(200);
        HttpResponse<String> s = app("POST", "/v1/family/enrollments/" + id + "/submit", a.token(), null);
        assertThat(s.statusCode()).as(s.body()).isEqualTo(200);
        return id;
    }

    UUID accountOf(String subject) throws Exception {
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "access_owner", "access_owner");
             Statement s = c.createStatement();
             ResultSet rs = s.executeQuery("select id from access.account where idp_subject = '" + subject + "'")) {
            rs.next();
            return rs.getObject(1, UUID.class);
        }
    }

    /** Single value as the groups owner with a group set (RLS is forced). */
    String asOwner(UUID group, String sql) throws Exception {
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "groups_owner", "groups_owner");
             Statement s = c.createStatement()) {
            s.execute("select set_config('app.tenant_id', '" + group + "', false)");
            if (!s.execute(sql)) {
                return null;
            }
            try (ResultSet rs = s.getResultSet()) {
                return rs.next() ? rs.getString(1) : null;
            }
        }
    }

    String events(UUID group, String like) throws Exception {
        return asOwner(group, "select coalesce(string_agg(type || ' ' || envelope::text, ' ' order by type), '') from groups.outbox where envelope::text like '%"
                + like + "%'");
    }

    static List<String> values(JsonNode list, String field) {
        List<String> r = new ArrayList<>();
        list.forEach(n -> r.add(n.path(field).asString()));
        return r;
    }

    static List<String> fields(JsonNode n) {
        List<String> r = new ArrayList<>();
        for (Iterator<String> i = n.propertyNames().iterator(); i.hasNext(); ) {
            r.add(i.next());
        }
        return r;
    }

    String dragoLink() throws Exception {
        return read(get("/v1/kraal/settings", session("tomas", DRAGO, true))).path("link").path("code").asString();
    }

    static <T> List<T> concurrently(int n, java.util.concurrent.Callable<T> task) throws Exception {
        List<CompletableFuture<T>> all = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            all.add(CompletableFuture.supplyAsync(() -> {
                try {
                    return task.call();
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }));
        }
        List<T> r = new ArrayList<>();
        for (CompletableFuture<T> f : all) {
            r.add(f.get());
        }
        return r;
    }

    // --- Finding a group ---------------------------------------------------------------------------------------

    @Test
    void the_search_finds_only_verified_searchable_groups_with_exactly_the_public_fields() throws Exception {
        Account a = newAccount();
        JsonNode found = read(app("GET", "/v1/family/groups?text=alcala", a.token(), null));
        assertThat(values(found.path("groups"), "id")).containsExactly(BREZO.toString());
        assertThat(found.path("page").asInt()).isEqualTo(1);
        assertThat(found.path("hasMore").asBoolean()).isFalse();
        JsonNode brezo = found.path("groups").get(0);
        // Exactly these fields: never addresses, schedules, scouters, number of members, places or activities.
        assertThat(fields(brezo)).containsExactly("id", "name", "town", "enrollmentOpen", "roundName", "sections");
        assertThat(fields(brezo.path("sections").get(0))).containsExactly("type", "name", "minAge", "maxAge");
        assertThat(brezo.path("town").asString()).isEqualTo("Alcalá de Henares");
        assertThat(brezo.path("roundName").asString()).isEqualTo("2026–27");
        assertThat(values(brezo.path("sections"), "type")).containsExactly("squirrels", "beavers", "cubs", "troop", "ventures", "rovers");
        assertThat(read(app("GET", "/v1/family/groups/" + BREZO + "/public", a.token(), null)).toString()).isEqualTo(brezo.toString());
        // Accents and case are ignored; fewer than 3 letters is not a search.
        assertThat(values(read(app("GET", "/v1/family/groups?text=BREZO", a.token(), null)).path("groups"), "id")).containsExactly(BREZO.toString());
        problem(app("GET", "/v1/family/groups?text=br", a.token(), null), 400, "invalid-request");
        problem(app("GET", "/v1/family/groups", a.token(), null), 400, "invalid-request");
        // Drago is link_only: neither in the search nor by id, the same as a group that does not exist.
        assertThat(read(app("GET", "/v1/family/groups?text=laguna", a.token(), null)).path("groups").size()).isZero();
        assertThat(read(app("GET", "/v1/family/groups?text=drago", a.token(), null)).path("groups").size()).isZero();
        JsonNode drago = problem(app("GET", "/v1/family/groups/" + DRAGO + "/public", a.token(), null), 404, "not-found");
        JsonNode nobody = problem(app("GET", "/v1/family/groups/" + UUID.randomUUID() + "/public", a.token(), null), 404, "not-found");
        assertThat(fields(drago)).isEqualTo(fields(nobody));
        assertThat(drago.path("title").asString()).isEqualTo(nobody.path("title").asString());
    }

    @Test
    void a_link_only_group_is_reached_through_its_link_and_a_renewed_link_stops_the_old_one() throws Exception {
        Account a = newAccount();
        String code = dragoLink();
        JsonNode drago = read(app("GET", "/v1/family/links/" + code, a.token(), null));
        assertThat(drago.path("id").asString()).isEqualTo(DRAGO.toString());
        assertThat(fields(drago)).containsExactly("id", "name", "town", "enrollmentOpen", "roundName", "sections");
        // An application with the link, submitted before renewing it.
        UUID before = Ids.newId();
        String surnames = unique();
        assertThat(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(before, DRAGO, code, "Nira", surnames, LocalDate.of(2016, 3, 3), null, null)).statusCode()).isEqualTo(200);
        assertThat(read(app("POST", "/v1/family/enrollments/" + before + "/submit", a.token(), null)).path("status").asString())
                .isEqualTo("submitted");
        // Without the link (or with a made-up one), Drago does not exist.
        problem(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(Ids.newId(), DRAGO, null, "Nira", surnames, LocalDate.of(2016, 3, 3), null, null)), 404, "not-found");
        problem(app("GET", "/v1/family/links/" + "x".repeat(22), a.token(), null), 404, "not-found");
        problem(app("GET", "/v1/family/links/short", a.token(), null), 404, "not-found");

        HttpResponse<String> renewed = submit("POST", "/v1/kraal/settings/link", session("tomas", DRAGO, true), null);
        assertThat(renewed.statusCode()).as(renewed.body()).isEqualTo(200);
        String newCode = read(renewed).path("link").path("code").asString();
        assertThat(newCode).isNotEqualTo(code);
        assertThat(read(renewed).path("link").path("url").asString()).isEqualTo("http://localhost:3000/enlaces/" + newCode);
        problem(app("GET", "/v1/family/links/" + code, a.token(), null), 404, "not-found");
        problem(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(Ids.newId(), DRAGO, code, "Nira", surnames, LocalDate.of(2016, 3, 3), null, null)), 404, "not-found");
        assertThat(read(app("GET", "/v1/family/links/" + newCode, a.token(), null)).path("id").asString()).isEqualTo(DRAGO.toString());
        // The one already submitted carries on: the family sees it and the kraal decides on it.
        assertThat(read(app("GET", "/v1/family/enrollments/" + before, a.token(), null)).path("status").asString()).isEqualTo("submitted");
        HttpResponse<String> waiting = submit("POST", "/v1/kraal/enrollments/" + before + "/waitlist", session("tomas", DRAGO, true), null);
        assertThat(waiting.statusCode()).as(waiting.body()).isEqualTo(200);
        assertThat(read(waiting).path("status").asString()).isEqualTo("waitlisted");
    }

    @Test
    void an_unverified_group_is_indistinguishable_from_a_missing_one_and_cannot_be_searchable_or_open() throws Exception {
        Account a = newAccount();
        String code = dragoLink();
        String tomas = session("tomas", DRAGO, true);
        asOwner(DRAGO, "update groups.scout_group set verified = false where id = '" + DRAGO + "'");
        problem(submit("PUT", "/v1/kraal/settings", tomas, "{\"visibility\":\"searchable\",\"enrollmentOpen\":false}"), 409, "group-not-verified");
        problem(submit("PUT", "/v1/kraal/settings", tomas, "{\"visibility\":\"link_only\",\"enrollmentOpen\":true}"), 409, "group-not-verified");
        HttpResponse<String> closed = submit("PUT", "/v1/kraal/settings", tomas, "{\"visibility\":\"link_only\",\"enrollmentOpen\":false}");
        assertThat(closed.statusCode()).as(closed.body()).isEqualTo(200);
        assertThat(read(closed).path("verified").asBoolean()).isFalse();
        JsonNode viaLink = problem(app("GET", "/v1/family/links/" + code, a.token(), null), 404, "not-found");
        JsonNode nobody = problem(app("GET", "/v1/family/links/" + "y".repeat(22), a.token(), null), 404, "not-found");
        assertThat(fields(viaLink)).isEqualTo(fields(nobody));
        problem(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(Ids.newId(), DRAGO, code, "Nira", unique(), LocalDate.of(2016, 3, 3), null, null)), 404, "not-found");
        problem(app("POST", "/v1/family/link-requests", a.token(), "{\"id\":\"" + Ids.newId() + "\",\"groupId\":\"" + DRAGO
                + "\",\"linkCode\":\"" + code + "\",\"name\":\"Noa\",\"surnames\":\"Hernández Afonso\",\"birthDate\":\"2015-09-09\"}"),
                404, "not-found");
    }

    @Test
    void the_search_and_the_links_have_a_limit_per_account() throws Exception {
        Account a = newAccount();
        int ok = 0;
        HttpResponse<String> last = null;
        for (int i = 0; i < 31; i++) {
            last = app("GET", "/v1/family/groups?text=brezo", a.token(), null);
            if (last.statusCode() == 200) {
                ok++;
            }
        }
        assertThat(ok).isEqualTo(30);
        problem(last, 429, "too-many-requests");
        // Another account is not affected.
        assertThat(app("GET", "/v1/family/groups?text=brezo", newAccount().token(), null).statusCode()).isEqualTo(200);
        Account b = newAccount();
        for (int i = 0; i < 10; i++) {
            app("GET", "/v1/family/links/" + "z".repeat(20) + i, b.token(), null);
        }
        problem(app("GET", "/v1/family/links/" + dragoLink(), b.token(), null), 429, "too-many-requests");
    }

    // --- "I'm already in this group" ---------------------------------------------------------------------------

    @Test
    void a_link_request_answers_the_same_for_a_real_or_a_made_up_member_in_similar_time() throws Exception {
        List<Long> real = new ArrayList<>();
        List<Long> fake = new ArrayList<>();
        String realBody = null;
        String fakeBody = null;
        for (int i = 0; i < 6; i++) {
            Account a = newAccount();
            for (int k = 0; k < 2; k++) {
                boolean isReal = (i + k) % 2 == 0;
                UUID id = Ids.newId();
                String body = "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO + "\",\"name\":\"" + (isReal ? "Lucía" : "Lucinda")
                        + "\",\"surnames\":\"Herrero Campos\",\"birthDate\":\"" + (isReal ? "2014-05-12" : "2014-05-13") + "\"}";
                long t = System.nanoTime();
                HttpResponse<String> r = app("POST", "/v1/family/link-requests", a.token(), body);
                long ms = (System.nanoTime() - t) / 1_000_000;
                assertThat(r.statusCode()).as(r.body()).isEqualTo(202);
                assertThat(read(r).path("id").asString()).isEqualTo(id.toString());
                (isReal ? real : fake).add(ms);
                String shape = r.body().replace(id.toString(), "ID");
                if (isReal) {
                    realBody = shape;
                } else {
                    fakeBody = shape;
                }
            }
        }
        assertThat(realBody).isEqualTo(fakeBody).isEqualTo("{\"id\":\"ID\"}");
        long medianReal = median(real);
        long medianFake = median(fake);
        // Same operations in both cases (the member is not looked up): the difference is noise.
        assertThat(Math.abs(medianReal - medianFake)).as(real + " vs " + fake).isLessThan(Math.max(60, Math.max(medianReal, medianFake)));
        // The secretary sees both, and the real one points to Lucía.
        JsonNode requests = read(get("/v1/kraal/link-requests", session("pablo", BREZO, true))).path("requests");
        List<JsonNode> lucia = new ArrayList<>();
        requests.forEach(n -> {
            if (n.path("name").asString().equals("Lucía") && n.path("birthDate").asString().equals("2014-05-12")) {
                lucia.add(n);
            }
        });
        assertThat(lucia).isNotEmpty();
        assertThat(lucia.get(0).path("matches").asString()).isEqualTo(SeedData.person("brezo", "lucia").toString());
    }

    static long median(List<Long> l) {
        List<Long> s = new ArrayList<>(l);
        s.sort(null);
        return s.get(s.size() / 2);
    }

    @Test
    void link_requests_are_idempotent_limited_to_three_a_day_and_handled_by_the_secretary() throws Exception {
        Account a = newAccount();
        UUID first = Ids.newId();
        String body = "{\"id\":\"" + first + "\",\"groupId\":\"" + BREZO + "\",\"name\":\"Mario\",\"surnames\":\"Herrero Campos\",\"birthDate\":\"2017-03-03\"}";
        List<HttpResponse<String>> same = concurrently(3, () -> app("POST", "/v1/family/link-requests", a.token(), body));
        same.forEach(r -> assertThat(r.statusCode()).as(r.body()).isEqualTo(202));
        for (int i = 0; i < 2; i++) {
            assertThat(app("POST", "/v1/family/link-requests", a.token(), body.replace(first.toString(), Ids.newId().toString()))
                    .statusCode()).isEqualTo(202);
        }
        JsonNode limit = problem(app("POST", "/v1/family/link-requests", a.token(),
                body.replace(first.toString(), Ids.newId().toString())), 429, "application-limit-reached");
        assertThat(limit.path("limit").asInt()).isEqualTo(3);
        // Repeating one already made still answers the same.
        assertThat(app("POST", "/v1/family/link-requests", a.token(), body).statusCode()).isEqualTo(202);
        problem(app("POST", "/v1/family/link-requests", a.token(), "{\"groupId\":\"" + BREZO + "\"}"), 400, "invalid-request");

        String pablo = session("pablo", BREZO, true);
        assertThat(submit("POST", "/v1/kraal/link-requests/" + first + "/handle", pablo, null).statusCode()).isEqualTo(204);
        assertThat(submit("POST", "/v1/kraal/link-requests/" + first + "/handle", pablo, null).statusCode()).isEqualTo(204);
        assertThat(values(read(get("/v1/kraal/link-requests", pablo)).path("requests"), "id")).doesNotContain(first.toString());
        problem(submit("POST", "/v1/kraal/link-requests/" + UUID.randomUUID() + "/handle", pablo, null), 404, "not-found");
    }

    // --- Applying -------------------------------------------------------------------------------------------------

    @Test
    void born_in_2014_goes_to_troop_and_born_in_2023_waits_without_an_error() throws Exception {
        Account a = newAccount();
        UUID id = Ids.newId();
        String surnames = unique();
        HttpResponse<String> draft = app("POST", "/v1/family/enrollments", a.token(),
                childDraft(id, BREZO, null, "Vera", surnames, LocalDate.of(2014, 2, 1), null, null));
        assertThat(draft.statusCode()).as(draft.body()).isEqualTo(200);
        JsonNode d = read(draft);
        assertThat(d.path("status").asString()).isEqualTo("draft");
        assertThat(d.path("group").path("name").asString()).isEqualTo("Grupo Scout Brezo 214");
        assertThat(d.path("roundName").asString()).isEqualTo("2026–27");
        assertThat(d.path("expectedSection").path("type").asString()).isEqualTo("troop");
        // Never the kraal's things in the family API.
        assertThat(fields(d)).doesNotContain("internalNote", "notices", "possibleDuplicates", "familyMessage", "ageInRound");

        JsonNode submitted = read(app("POST", "/v1/family/enrollments/" + id + "/submit", a.token(), null));
        assertThat(submitted.path("status").asString()).isEqualTo("submitted");
        assertThat(submitted.path("expectedSection").path("id").asString()).isEqualTo(TROOP.toString());
        assertThat(submitted.path("submittedAt").isMissingNode()).isFalse();
        // Once submitted, the draft can no longer be changed.
        JsonNode closed = problem(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(id, BREZO, null, "Vera", surnames, LocalDate.of(2014, 2, 1), null, null)), 409, "transition-not-allowed");
        assertThat(closed.path("enrollmentStatus").asString()).isEqualTo("submitted");

        UUID baby = Ids.newId();
        assertThat(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(baby, BREZO, null, "Iker", surnames, LocalDate.of(2023, 5, 5), null, null)).statusCode()).isEqualTo(200);
        HttpResponse<String> waiting = app("POST", "/v1/family/enrollments/" + baby + "/submit", a.token(), null);
        assertThat(waiting.statusCode()).as(waiting.body()).isEqualTo(200);
        assertThat(read(waiting).path("status").asString()).isEqualTo("waitlisted");
        assertThat(read(waiting).path("expectedSection").isMissingNode()).isTrue();
        assertThat(read(waiting).path("waitlistedSince").isMissingNode()).isFalse();

        // The events carry identifiers only.
        String events = events(BREZO, id.toString()) + events(BREZO, baby.toString());
        assertThat(events).contains("groups.enrollment-submitted.v1").contains("groups.enrollment-waitlisted.v1")
                .doesNotContain("Vera").doesNotContain("Iker").doesNotContain(surnames).doesNotContain("@example.com").doesNotContain("2014-02-01");

        // Without a section: only the group coordination sees it; it cannot be admitted without choosing one.
        String irene = session("irene", BREZO, true);
        assertThat(values(read(get("/v1/kraal/enrollments", irene)).path("enrollments"), "id")).contains(id.toString())
                .doesNotContain(baby.toString());
        problem(get("/v1/kraal/enrollments/" + baby, irene), 404, "not-found");
        String marta = session("marta", BREZO, true);
        JsonNode inbox = read(get("/v1/kraal/enrollments?status=waitlisted", marta));
        assertThat(values(inbox.path("enrollments"), "id")).contains(baby.toString()).doesNotContain(id.toString());
        assertThat(values(inbox.path("enrollments"), "status")).containsOnly("waitlisted");
        problem(submit("POST", "/v1/kraal/enrollments/" + baby + "/admit", marta, null), 409, "no-section");
        HttpResponse<String> toSquirrels = submit("POST", "/v1/kraal/enrollments/" + baby + "/admit", marta,
                "{\"sectionId\":\"" + SQUIRRELS + "\"}");
        assertThat(toSquirrels.statusCode()).as(toSquirrels.body()).isEqualTo(200);
        assertThat(read(toSquirrels).path("section").path("type").asString()).isEqualTo("squirrels");
    }

    @Test
    void submitting_twice_or_at_once_creates_a_single_application_and_a_single_event() throws Exception {
        Account a = newAccount();
        UUID id = Ids.newId();
        String body = childDraft(id, BREZO, null, "Gael", unique(), LocalDate.of(2015, 6, 6), null, null);
        List<HttpResponse<String>> drafts = concurrently(4, () -> app("POST", "/v1/family/enrollments", a.token(), body));
        drafts.forEach(r -> assertThat(r.statusCode()).as(r.body()).isEqualTo(200));
        List<HttpResponse<String>> submits = concurrently(4, () -> app("POST", "/v1/family/enrollments/" + id + "/submit", a.token(), null));
        submits.forEach(r -> assertThat(r.statusCode()).as(r.body()).isEqualTo(200));
        assertThat(submits.stream().map(r -> read(r).path("status").asString()).distinct().toList()).containsExactly("submitted");
        assertThat(read(app("POST", "/v1/family/enrollments/" + id + "/submit", a.token(), null)).path("status").asString()).isEqualTo("submitted");
        assertThat(values(read(app("GET", "/v1/family/enrollments", a.token(), null)).path("enrollments"), "id")).containsExactly(id.toString());
        assertThat(asOwner(BREZO, "select count(*) from groups.outbox where type = 'groups.enrollment-submitted.v1' and envelope::text like '%" + id + "%'"))
                .isEqualTo("1");
    }

    @Test
    void an_incomplete_application_says_which_fields_and_a_draft_can_be_withdrawn() throws Exception {
        Account a = newAccount();
        UUID id = Ids.newId();
        assertThat(app("POST", "/v1/family/enrollments", a.token(),
                "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO + "\",\"forWhom\":\"child\"}").statusCode()).isEqualTo(200);
        JsonNode missing = problem(app("POST", "/v1/family/enrollments/" + id + "/submit", a.token(), null), 400, "enrollment-incomplete");
        assertThat(missing.path("fields").toString()).contains("member.name", "member.surnames", "member.birthDate", "guardians");
        problem(app("POST", "/v1/family/enrollments", a.token(), "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO
                + "\",\"forWhom\":\"child\",\"memberEmail\":\"not-an-email\"}"), 400, "invalid-request");
        problem(app("POST", "/v1/family/enrollments", a.token(), "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO
                + "\",\"forWhom\":\"cousin\"}"), 400, "invalid-request");
        JsonNode withdrawn = read(app("POST", "/v1/family/enrollments/" + id + "/withdraw", a.token(), null));
        assertThat(withdrawn.path("status").asString()).isEqualTo("withdrawn");
        assertThat(read(app("POST", "/v1/family/enrollments/" + id + "/withdraw", a.token(), null)).path("status").asString())
                .isEqualTo("withdrawn");
        problem(app("POST", "/v1/family/enrollments/" + id + "/submit", a.token(), null), 409, "transition-not-allowed");
        // The kraal never sees drafts.
        problem(get("/v1/kraal/enrollments/" + id, session("marta", BREZO, true)), 404, "not-found");
    }

    @Test
    void at_most_five_open_applications_per_account_and_closed_ones_free_their_place() throws Exception {
        Account a = newAccount();
        List<UUID> ids = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            UUID id = Ids.newId();
            ids.add(id);
            HttpResponse<String> r = app("POST", "/v1/family/enrollments", a.token(),
                    childDraft(id, BREZO, null, "Hijo" + i, unique(), LocalDate.of(2015, 1, 1 + i), null, null));
            assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        }
        JsonNode limit = problem(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(Ids.newId(), BREZO, null, "Hijo6", unique(), LocalDate.of(2015, 2, 2), null, null)), 429, "application-limit-reached");
        assertThat(limit.path("limit").asInt()).isEqualTo(5);
        assertThat(app("POST", "/v1/family/enrollments/" + ids.get(0) + "/withdraw", a.token(), null).statusCode()).isEqualTo(200);
        assertThat(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(Ids.newId(), BREZO, null, "Hijo6", unique(), LocalDate.of(2015, 2, 2), null, null)).statusCode()).isEqualTo(200);
    }

    @Test
    void with_enrollment_closed_nothing_new_starts_or_is_submitted_but_a_draft_can_still_be_saved() throws Exception {
        Account a = newAccount();
        UUID id = Ids.newId();
        String surnames = unique();
        assertThat(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(id, BREZO, null, "Lola", surnames, LocalDate.of(2016, 1, 1), null, null)).statusCode()).isEqualTo(200);
        String marta = session("marta", BREZO, true);
        HttpResponse<String> closed = submit("PUT", "/v1/kraal/settings", marta, "{\"visibility\":\"searchable\",\"enrollmentOpen\":false}");
        assertThat(closed.statusCode()).as(closed.body()).isEqualTo(200);
        assertThat(read(closed).path("preview").path("enrollmentOpen").asBoolean()).isFalse();
        assertThat(read(app("GET", "/v1/family/groups/" + BREZO + "/public", a.token(), null)).path("enrollmentOpen").asBoolean()).isFalse();
        problem(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(Ids.newId(), BREZO, null, "Lola", surnames, LocalDate.of(2016, 1, 1), null, null)), 409, "enrollment-closed");
        problem(app("POST", "/v1/family/enrollments/" + id + "/submit", a.token(), null), 409, "enrollment-closed");
        assertThat(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(id, BREZO, null, "Lola María", surnames, LocalDate.of(2016, 1, 1), null, null)).statusCode()).isEqualTo(200);
    }

    // --- Deciding ---------------------------------------------------------------------------------------------------

    @Test
    void once_admitted_the_family_sees_its_daughter_without_logging_in_again() throws Exception {
        Account a = newAccount();
        String surnames = unique();
        UUID id = Ids.newId();
        String fatherEmail = "padre-" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        assertThat(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(id, BREZO, null, "Alma", surnames, LocalDate.of(2014, 9, 9), fatherEmail, null)).statusCode()).isEqualTo(200);
        assertThat(app("POST", "/v1/family/enrollments/" + id + "/submit", a.token(), null).statusCode()).isEqualTo(200);
        // Before admission the applicant belongs to no group: any other group resource is refused.
        problem(submit("PUT", "/v1/session/context", a.token(), "{\"groupId\":\"" + BREZO + "\"}"), 403, "not-linked-to-group");
        problem(app("GET", "/v1/family/children", a.token(), null), 409, "no-active-group");
        problem(app("GET", "/v1/family/children/" + SeedData.person("brezo", "lucia"), a.token(), null), 409, "no-active-group");
        problem(get("/v1/kraal/members", Tokens.withSecondFactor(a.subject(), sid())), 409, "no-active-group");
        assertThat(read(get("/v1/accounts/me/contexts", a.token())).path("contexts").size()).isZero();

        String irene = session("irene", BREZO, true);
        JsonNode detail = read(get("/v1/kraal/enrollments/" + id, irene));
        assertThat(detail.path("guardians").get(0).path("applicant").asBoolean()).isTrue();
        assertThat(detail.path("guardians").get(0).path("email").asString()).isEqualTo(a.email());
        assertThat(detail.path("guardians").get(1).path("email").asString()).isEqualTo(fatherEmail);
        assertThat(detail.path("ageInRound").asInt()).isEqualTo(12);
        HttpResponse<String> admitted = submit("POST", "/v1/kraal/enrollments/" + id + "/admit", irene,
                "{\"rights\":[{\"index\":0,\"rights\":[\"view\",\"documents\",\"sign\",\"pay\",\"notices\",\"pickup\"]},{\"index\":1,\"rights\":[\"view\",\"notices\"]}]}");
        assertThat(admitted.statusCode()).as(admitted.body()).isEqualTo(200);
        JsonNode adm = read(admitted);
        assertThat(adm.path("status").asString()).isEqualTo("admitted");
        String member = adm.path("memberId").asString();
        assertThat(member).isNotEmpty();

        // The same token as before: the server already knows her and she sees her daughter.
        HttpResponse<String> set = submit("PUT", "/v1/session/context", a.token(), "{\"groupId\":\"" + BREZO + "\"}");
        assertThat(set.statusCode()).as(set.body()).isEqualTo(200);
        JsonNode children = read(app("GET", "/v1/family/children", a.token(), null)).path("children");
        assertThat(values(children, "id")).containsExactly(member);
        assertThat(children.get(0).path("section").path("type").asString()).isEqualTo("troop");
        assertThat(read(app("GET", "/v1/family/enrollments/" + id, a.token(), null)).path("status").asString()).isEqualTo("admitted");
        // Drago stays closed.
        problem(submit("PUT", "/v1/session/context", a.token(), "{\"groupId\":\"" + DRAGO + "\"}"), 403, "not-linked-to-group");
        // The father has his invitation with the rights chosen; the kraal sees the new member in troop.
        assertThat(asOwner(BREZO, "select count(*) from groups.invitation where email = '" + fatherEmail + "' and status = 'submitted'")).isEqualTo("1");
        JsonNode record = read(get("/v1/kraal/members/" + member, irene));
        assertThat(record.path("section").path("id").asString()).isEqualTo(TROOP.toString());
        assertThat(values(record.path("guardians"), "name")).containsExactly("Madre", "Padre");
        assertThat(record.path("guardians").get(1).path("rights").toString()).isEqualTo("[\"view\",\"notices\"]");
        // The admission event: identifiers only.
        String events = events(BREZO, id.toString());
        assertThat(events).contains("groups.enrollment-admitted.v1").contains(member).doesNotContain("Alma").doesNotContain(surnames)
                .doesNotContain("@example.com");
        // Decided: nothing else can be done with it.
        problem(submit("POST", "/v1/kraal/enrollments/" + id + "/reject", irene, null), 409, "enrollment-already-decided");
        problem(app("POST", "/v1/family/enrollments/" + id + "/withdraw", a.token(), null), 409, "transition-not-allowed");
    }

    @Test
    void two_concurrent_admissions_one_wins_and_the_other_is_told_it_was_already_decided() throws Exception {
        UUID id = apply(newAccount(), "Unai", unique(), LocalDate.of(2013, 10, 10));
        String marta = session("marta", BREZO, true);
        String irene = session("irene", BREZO, true);
        List<HttpResponse<String>> r = concurrently(2, new java.util.concurrent.Callable<>() {
            final java.util.concurrent.atomic.AtomicInteger n = new java.util.concurrent.atomic.AtomicInteger();

            public HttpResponse<String> call() throws Exception {
                return submit("POST", "/v1/kraal/enrollments/" + id + "/admit", n.getAndIncrement() == 0 ? marta : irene, null);
            }
        });
        List<Integer> statuses = r.stream().map(HttpResponse::statusCode).sorted().toList();
        assertThat(statuses).as(r.get(0).body() + " " + r.get(1).body()).containsExactly(200, 409);
        HttpResponse<String> lost = r.stream().filter(x -> x.statusCode() == 409).findFirst().orElseThrow();
        assertThat(problem(lost, 409, "enrollment-already-decided").path("enrollmentStatus").asString()).isEqualTo("admitted");
        assertThat(asOwner(BREZO, "select count(*) from groups.enrollment_application a join groups.person p on p.id = a.member_id where a.id = '" + id + "'"))
                .isEqualTo("1");
        assertThat(asOwner(BREZO, "select count(*) from groups.outbox where type = 'groups.enrollment-admitted.v1' and envelope::text like '%" + id + "%'"))
                .isEqualTo("1");
    }

    @Test
    void a_full_section_needs_explicit_confirmation() throws Exception {
        UUID id = apply(newAccount(), "Íñigo", unique(), LocalDate.of(2014, 11, 11));
        String marta = session("marta", BREZO, true);
        int taken = 0;
        for (JsonNode s : read(get("/v1/kraal/settings", marta)).path("sections")) {
            if (s.path("section").path("id").asString().equals(TROOP.toString())) {
                taken = s.path("taken").asInt();
            }
        }
        HttpResponse<String> capped = submit("PUT", "/v1/kraal/settings", marta, "{\"visibility\":\"searchable\",\"enrollmentOpen\":true,"
                + "\"capacities\":[{\"sectionId\":\"" + TROOP + "\",\"capacity\":" + taken + "}]}");
        assertThat(capped.statusCode()).as(capped.body()).isEqualTo(200);
        JsonNode full = problem(submit("POST", "/v1/kraal/enrollments/" + id + "/admit", marta, null), 409, "section-full");
        assertThat(full.path("taken").asInt()).isEqualTo(taken);
        assertThat(full.path("capacity").asInt()).isEqualTo(taken);
        problem(submit("POST", "/v1/kraal/enrollments/" + id + "/admit", marta, "{\"confirmOverCapacity\":false}"), 409, "section-full");
        HttpResponse<String> ok = submit("POST", "/v1/kraal/enrollments/" + id + "/admit", marta, "{\"confirmOverCapacity\":true}");
        assertThat(ok.statusCode()).as(ok.body()).isEqualTo(200);
        JsonNode inbox = read(get("/v1/kraal/enrollments", marta));
        for (JsonNode s : inbox.path("sections")) {
            if (s.path("section").path("id").asString().equals(TROOP.toString())) {
                assertThat(s.path("taken").asInt()).isEqualTo(taken + 1);
                assertThat(s.path("capacity").asInt()).isEqualTo(taken);
            }
        }
        problem(submit("PUT", "/v1/kraal/settings", marta, "{\"visibility\":\"searchable\",\"enrollmentOpen\":true,"
                + "\"capacities\":[{\"sectionId\":\"" + TROOP + "\",\"capacity\":501}]}"), 400, "invalid-request");
        problem(submit("PUT", "/v1/kraal/settings", marta, "{\"visibility\":\"everyone\",\"enrollmentOpen\":true}"), 400, "invalid-request");
        problem(submit("PUT", "/v1/kraal/settings", marta, "{\"visibility\":\"searchable\",\"enrollmentOpen\":true,"
                + "\"capacities\":[{\"sectionId\":\"" + SeedData.section("drago", "troop") + "\",\"capacity\":3}]}"), 404, "not-found");
    }

    @Test
    void waitlist_and_reject_with_an_internal_note_the_family_never_sees() throws Exception {
        Account a = newAccount();
        UUID id = apply(a, "Leire", unique(), LocalDate.of(2012, 4, 4));
        String irene = session("irene", BREZO, true);
        JsonNode waiting = read(submit("POST", "/v1/kraal/enrollments/" + id + "/waitlist", irene, null));
        assertThat(waiting.path("status").asString()).isEqualTo("waitlisted");
        assertThat(waiting.path("waitlistedSince").isMissingNode()).isFalse();
        problem(submit("POST", "/v1/kraal/enrollments/" + id + "/waitlist", irene, null), 409, "transition-not-allowed");
        assertThat(read(app("GET", "/v1/family/enrollments/" + id, a.token(), null)).path("status").asString()).isEqualTo("waitlisted");

        String note = "NOTA-INTERNA-" + UUID.randomUUID();
        HttpResponse<String> rejected = submit("POST", "/v1/kraal/enrollments/" + id + "/reject", irene,
                "{\"familyMessage\":\"No quedan plazas este año.\",\"internalNote\":\"" + note + "\"}");
        assertThat(rejected.statusCode()).as(rejected.body()).isEqualTo(200);
        assertThat(read(rejected).path("internalNote").asString()).isEqualTo(note);
        assertThat(read(get("/v1/kraal/enrollments/" + id, irene)).path("internalNote").asString()).isEqualTo(note);
        // In the family API: the message yes, the note never (detail and list).
        HttpResponse<String> mine = app("GET", "/v1/family/enrollments/" + id, a.token(), null);
        assertThat(read(mine).path("status").asString()).isEqualTo("rejected");
        assertThat(read(mine).path("groupMessage").asString()).isEqualTo("No quedan plazas este año.");
        assertThat(mine.body()).doesNotContain(note).doesNotContain("internalNote");
        assertThat(app("GET", "/v1/family/enrollments", a.token(), null).body()).doesNotContain(note).doesNotContain("internalNote");
        assertThat(events(BREZO, id.toString())).contains("groups.enrollment-rejected.v1").doesNotContain(note).doesNotContain("plazas");
        problem(submit("POST", "/v1/kraal/enrollments/" + id + "/reject", irene,
                "{\"internalNote\":\"" + "x".repeat(2001) + "\"}"), 400, "invalid-request");
    }

    @Test
    void the_troop_coordinator_neither_sees_nor_decides_other_sections_and_others_cannot_decide() throws Exception {
        UUID cubs = apply(newAccount(), "Pau", unique(), LocalDate.of(2017, 1, 1));
        UUID troop = apply(newAccount(), "Nico", unique(), LocalDate.of(2013, 1, 1));
        String irene = session("irene", BREZO, true);
        JsonNode inbox = read(get("/v1/kraal/enrollments", irene));
        assertThat(values(inbox.path("enrollments"), "id")).contains(troop.toString()).doesNotContain(cubs.toString());
        assertThat(inbox.path("sections").size()).isEqualTo(1);
        assertThat(inbox.path("sections").get(0).path("section").path("type").asString()).isEqualTo("troop");
        problem(get("/v1/kraal/enrollments/" + cubs, irene), 404, "not-found");
        problem(submit("POST", "/v1/kraal/enrollments/" + cubs + "/admit", irene, null), 404, "not-found");
        problem(submit("POST", "/v1/kraal/enrollments/" + cubs + "/reject", irene, null), 404, "not-found");
        problem(submit("POST", "/v1/kraal/enrollments/" + cubs + "/waitlist", irene, null), 404, "not-found");
        // Moving a troop application to cubs is not hers to do either.
        problem(submit("POST", "/v1/kraal/enrollments/" + troop + "/admit", irene, "{\"sectionId\":\"" + CUBS + "\"}"), 403, "forbidden");
        // The group coordination sees both.
        assertThat(values(read(get("/v1/kraal/enrollments", session("marta", BREZO, true))).path("enrollments"), "id"))
                .contains(troop.toString(), cubs.toString());
        assertThat(values(read(get("/v1/kraal/enrollments?section=" + CUBS, session("marta", BREZO, true))).path("enrollments"), "id"))
                .contains(cubs.toString()).doesNotContain(troop.toString());
        // Scouter, secretary, treasurer and a family: no.
        for (String key : List.of("raul", "pablo", "elena", "ana")) {
            String s = session(key, BREZO, true);
            problem(get("/v1/kraal/enrollments", s), 403, "forbidden");
            problem(get("/v1/kraal/enrollments/" + troop, s), 403, "forbidden");
            problem(submit("POST", "/v1/kraal/enrollments/" + troop + "/admit", s, null), 403, "forbidden");
            problem(submit("POST", "/v1/kraal/enrollments/" + troop + "/waitlist", s, null), 403, "forbidden");
            problem(submit("POST", "/v1/kraal/enrollments/" + troop + "/reject", s, null), 403, "forbidden");
        }
        problem(get("/v1/kraal/enrollments?status=lost", session("marta", BREZO, true)), 400, "invalid-request");
    }

    @Test
    void a_19_year_old_enrolls_alone_and_at_17_cannot() throws Exception {
        LocalDate today = LocalDate.ofInstant(clock.instant(), ZoneId.of("Europe/Madrid"));
        Account young = newAccount();
        UUID seventeen = Ids.newId();
        assertThat(app("POST", "/v1/family/enrollments", young.token(),
                selfDraft(seventeen, BREZO, "Iris", unique(), today.minusYears(17))).statusCode()).isEqualTo(200);
        problem(app("POST", "/v1/family/enrollments/" + seventeen + "/submit", young.token(), null), 409, "not-yet-adult");
        UUID noContact = Ids.newId();
        assertThat(app("POST", "/v1/family/enrollments", young.token(), "{\"id\":\"" + noContact + "\",\"groupId\":\"" + BREZO
                + "\",\"forWhom\":\"self\",\"member\":{\"name\":\"Iris\",\"surnames\":\"X\",\"birthDate\":\"" + today.minusYears(19) + "\"}}")
                .statusCode()).isEqualTo(200);
        assertThat(problem(app("POST", "/v1/family/enrollments/" + noContact + "/submit", young.token(), null), 400, "enrollment-incomplete")
                .path("fields").toString()).contains("emergencyContact");

        Account rover = newAccount();
        UUID id = Ids.newId();
        String surnames = unique();
        assertThat(app("POST", "/v1/family/enrollments", rover.token(),
                selfDraft(id, BREZO, "Ander", surnames, today.minusYears(19))).statusCode()).isEqualTo(200);
        JsonNode submitted = read(app("POST", "/v1/family/enrollments/" + id + "/submit", rover.token(), null));
        assertThat(submitted.path("status").asString()).isEqualTo("submitted");
        assertThat(submitted.path("expectedSection").path("type").asString()).isEqualTo("rovers");
        String marta = session("marta", BREZO, true);
        assertThat(read(get("/v1/kraal/enrollments/" + id, marta)).path("notices").toString()).isEqualTo("[\"adult\"]");
        HttpResponse<String> admitted = submit("POST", "/v1/kraal/enrollments/" + id + "/admit", marta, null);
        assertThat(admitted.statusCode()).as(admitted.body()).isEqualTo(200);
        String member = read(admitted).path("memberId").asString();
        // Holder of their own record from the first moment, with the same token.
        assertThat(submit("PUT", "/v1/session/context", rover.token(), "{\"groupId\":\"" + BREZO + "\"}").statusCode()).isEqualTo(200);
        JsonNode record = read(app("GET", "/v1/family/me/record", rover.token(), null));
        assertThat(record.path("id").asString()).isEqualTo(member);
        assertThat(record.path("section").path("type").asString()).isEqualTo("rovers");
        assertThat(read(app("GET", "/v1/family/children", rover.token(), null)).path("children").size()).isZero();
    }

    @Test
    void a_mother_enrolls_her_19_year_old_keeps_managing_and_both_applications_show_as_duplicates() throws Exception {
        LocalDate today = LocalDate.ofInstant(clock.instant(), ZoneId.of("Europe/Madrid"));
        LocalDate birth = today.minusYears(19).minusDays(3);
        String surnames = unique();
        Account mother = newAccount();
        Account son = newAccount();
        String sonEmail = "hijo-" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        UUID byMother = Ids.newId();
        assertThat(app("POST", "/v1/family/enrollments", mother.token(),
                childDraft(byMother, BREZO, null, "Mikel", surnames, birth, null, sonEmail)).statusCode()).isEqualTo(200);
        assertThat(app("POST", "/v1/family/enrollments/" + byMother + "/submit", mother.token(), null).statusCode()).isEqualTo(200);
        UUID bySon = Ids.newId();
        assertThat(app("POST", "/v1/family/enrollments", son.token(), selfDraft(bySon, BREZO, "Mikel", surnames, birth)).statusCode()).isEqualTo(200);
        assertThat(app("POST", "/v1/family/enrollments/" + bySon + "/submit", son.token(), null).statusCode()).isEqualTo(200);

        String marta = session("marta", BREZO, true);
        JsonNode inbox = read(get("/v1/kraal/enrollments", marta)).path("enrollments");
        for (JsonNode n : inbox) {
            if (n.path("id").asString().equals(byMother.toString()) || n.path("id").asString().equals(bySon.toString())) {
                assertThat(n.path("notices").toString()).contains("possible-duplicate").contains("adult");
            }
        }
        JsonNode detail = read(get("/v1/kraal/enrollments/" + byMother, marta));
        assertThat(detail.path("possibleDuplicates").size()).isEqualTo(1);
        assertThat(detail.path("possibleDuplicates").get(0).asString()).isEqualTo(bySon.toString());
        assertThat(detail.path("memberEmail").asString()).isEqualTo(sonEmail);

        // The kraal admits the mother's and rejects the son's.
        HttpResponse<String> admitted = submit("POST", "/v1/kraal/enrollments/" + byMother + "/admit", marta, null);
        assertThat(admitted.statusCode()).as(admitted.body()).isEqualTo(200);
        String member = read(admitted).path("memberId").asString();
        assertThat(submit("POST", "/v1/kraal/enrollments/" + bySon + "/reject", marta, "{\"familyMessage\":\"Ya te inscribió tu madre.\"}")
                .statusCode()).isEqualTo(200);
        // She keeps managing: her son is in her children, with every right.
        assertThat(submit("PUT", "/v1/session/context", mother.token(), "{\"groupId\":\"" + BREZO + "\"}").statusCode()).isEqualTo(200);
        JsonNode children = read(app("GET", "/v1/family/children", mother.token(), null)).path("children");
        assertThat(values(children, "id")).containsExactly(member);
        assertThat(children.get(0).path("myRights").size()).isEqualTo(6);
        assertThat(read(app("GET", "/v1/family/children/" + member, mother.token(), null)).path("adult").asBoolean()).isTrue();
        // And he is invited to create his account as holder.
        assertThat(asOwner(BREZO, "select type from groups.invitation where email = '" + sonEmail + "'")).isEqualTo("holder");
    }

    @Test
    void enrolling_a_sibling_reuses_the_guardian_and_warns_the_kraal() throws Exception {
        // A new family enrolls a first child and, once admitted, a second one.
        Account a = newAccount();
        String surnames = unique();
        String marta = session("marta", BREZO, true);
        UUID first = apply(a, "Sara", surnames, LocalDate.of(2013, 2, 2));
        assertThat(read(get("/v1/kraal/enrollments/" + first, marta)).path("notices").toString()).doesNotContain("sibling-in-group");
        String firstMember = read(submit("POST", "/v1/kraal/enrollments/" + first + "/admit", marta, null)).path("memberId").asString();
        UUID second = apply(a, "Teo", surnames, LocalDate.of(2017, 7, 7));
        assertThat(read(get("/v1/kraal/enrollments/" + second, marta)).path("notices").toString()).contains("sibling-in-group");
        HttpResponse<String> admitted = submit("POST", "/v1/kraal/enrollments/" + second + "/admit", marta, null);
        assertThat(admitted.statusCode()).as(admitted.body()).isEqualTo(200);
        String member = read(admitted).path("memberId").asString();
        // The mother is still one person in the group, now with two children.
        assertThat(asOwner(BREZO, "select count(*) from groups.person where name = 'Madre' and surnames = '" + surnames + "'")).isEqualTo("1");
        assertThat(submit("PUT", "/v1/session/context", a.token(), "{\"groupId\":\"" + BREZO + "\"}").statusCode()).isEqualTo(200);
        assertThat(values(read(app("GET", "/v1/family/children", a.token(), null)).path("children"), "id"))
                .containsExactlyInAnyOrder(firstMember, member);
    }

    @Test
    void admitting_a_second_child_answers_only_when_the_family_already_has_its_rights() throws Exception {
        // The account is already linked by the first child: that alone does not mean the second one's rights are applied.
        Account a = newAccount();
        String surnames = unique();
        String marta = session("marta", BREZO, true);
        UUID first = apply(a, "Vera", surnames, LocalDate.of(2013, 2, 2));
        assertThat(submit("POST", "/v1/kraal/enrollments/" + first + "/admit", marta, null).statusCode()).isEqualTo(200);
        assertThat(submit("PUT", "/v1/session/context", a.token(), "{\"groupId\":\"" + BREZO + "\"}").statusCode()).isEqualTo(200);
        UUID second = apply(a, "Gael", surnames, LocalDate.of(2014, 7, 7));
        // The event with the rights is delivered a second late, as after a failed attempt.
        asOwner(BREZO, """
                create function groups.delay_link() returns trigger language plpgsql as $$
                begin new.next_attempt_at := new.next_attempt_at + interval '1 second'; return new; end $$""");
        try {
            asOwner(BREZO, """
                    create trigger delay_link before insert on groups.outbox for each row
                    when (new.type = 'groups.guardian-linked.v1') execute function groups.delay_link()""");
            HttpResponse<String> admitted = submit("POST", "/v1/kraal/enrollments/" + second + "/admit", marta, null);
            assertThat(admitted.statusCode()).as(admitted.body()).isEqualTo(200);
            String member = read(admitted).path("memberId").asString();
            HttpResponse<String> health = app("GET", "/v1/family/children/" + member + "/health", a.token(), null);
            assertThat(health.statusCode()).as(health.body()).isEqualTo(200);
        } finally {
            asOwner(BREZO, "drop function groups.delay_link() cascade");
        }
    }

    @Test
    void a_blocked_account_cannot_apply_again_and_its_link_requests_are_discarded_silently() throws Exception {
        Account a = newAccount();
        UUID id = apply(a, "Hodei", unique(), LocalDate.of(2016, 8, 8));
        problem(submit("POST", "/v1/kraal/enrollments/" + id + "/block-account", session("irene", BREZO, true), null), 403, "forbidden");
        problem(submit("POST", "/v1/kraal/enrollments/" + id + "/block-account", session("pablo", BREZO, true), null), 403, "forbidden");
        String marta = session("marta", BREZO, true);
        assertThat(submit("POST", "/v1/kraal/enrollments/" + id + "/block-account", marta, null).statusCode()).isEqualTo(204);
        assertThat(submit("POST", "/v1/kraal/enrollments/" + id + "/block-account", marta, null).statusCode()).isEqualTo(204);
        problem(submit("POST", "/v1/kraal/enrollments/" + UUID.randomUUID() + "/block-account", marta, null), 404, "not-found");
        // What was already submitted stays in the inbox.
        assertThat(values(read(get("/v1/kraal/enrollments", marta)).path("enrollments"), "id")).contains(id.toString());
        problem(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(Ids.newId(), BREZO, null, "Hodei", unique(), LocalDate.of(2016, 8, 8), null, null)), 403, "applications-not-accepted");
        UUID request = Ids.newId();
        HttpResponse<String> r = app("POST", "/v1/family/link-requests", a.token(), "{\"id\":\"" + request + "\",\"groupId\":\"" + BREZO
                + "\",\"name\":\"Hodei\",\"surnames\":\"X\",\"birthDate\":\"2016-08-08\"}");
        assertThat(r.statusCode()).isEqualTo(202);
        assertThat(values(read(get("/v1/kraal/link-requests", session("pablo", BREZO, true))).path("requests"), "id"))
                .doesNotContain(request.toString());
        // Drago is not affected by Brezo's block.
        String code = dragoLink();
        assertThat(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(Ids.newId(), DRAGO, code, "Hodei", unique(), LocalDate.of(2016, 8, 8), null, null)).statusCode()).isEqualTo(200);
    }

    // --- Settings ---------------------------------------------------------------------------------------------------

    @Test
    void only_the_group_coordination_sees_and_changes_the_settings() throws Exception {
        String marta = session("marta", BREZO, true);
        JsonNode s = read(get("/v1/kraal/settings", marta));
        assertThat(s.path("verified").asBoolean()).isTrue();
        assertThat(s.path("visibility").asString()).isEqualTo("searchable");
        assertThat(s.path("link").path("url").asString()).startsWith("http://localhost:3000/enlaces/");
        assertThat(s.path("sections").size()).isEqualTo(6);
        assertThat(s.path("preview").path("id").asString()).isEqualTo(BREZO.toString());
        assertThat(fields(s.path("preview"))).containsExactly("id", "name", "town", "enrollmentOpen", "roundName", "sections");
        for (String key : List.of("irene", "pablo", "raul", "elena", "ana")) {
            String t = session(key, BREZO, true);
            problem(get("/v1/kraal/settings", t), 403, "forbidden");
            problem(submit("PUT", "/v1/kraal/settings", t, "{\"visibility\":\"link_only\",\"enrollmentOpen\":false}"), 403, "forbidden");
            problem(submit("POST", "/v1/kraal/settings/link", t, null), 403, "forbidden");
        }
        // Link only: Brezo disappears from the search.
        Account a = newAccount();
        assertThat(submit("PUT", "/v1/kraal/settings", marta, "{\"visibility\":\"link_only\",\"enrollmentOpen\":true}").statusCode()).isEqualTo(200);
        assertThat(read(app("GET", "/v1/family/groups?text=brezo", a.token(), null)).path("groups").size()).isZero();
        problem(app("GET", "/v1/family/groups/" + BREZO + "/public", a.token(), null), 404, "not-found");
        problem(submit("PUT", "/v1/kraal/settings", marta, "{\"visibility\":\"searchable\"}"), 400, "invalid-request");
    }

    // --- Leaks between groups ---------------------------------------------------------------------------------------

    @Test
    void no_kraal_operation_reaches_the_other_groups_applications_settings_or_requests() throws Exception {
        String tomas = session("tomas", DRAGO, true);
        JsonNode inbox = read(get("/v1/kraal/enrollments", tomas));
        assertThat(values(inbox.path("enrollments"), "id")).contains(SEED_APPLICATION_DRAGO.toString()).doesNotContain(SEED_APPLICATION.toString());
        inbox.path("sections").forEach(o -> assertThat(o.path("section").path("id").asString())
                .isNotIn(TROOP.toString(), CUBS.toString(), SQUIRRELS.toString()));
        for (String op : List.of("admit", "waitlist", "reject")) {
            problem(submit("POST", "/v1/kraal/enrollments/" + SEED_APPLICATION + "/" + op, tomas, null), 404, "not-found");
        }
        problem(get("/v1/kraal/enrollments/" + SEED_APPLICATION, tomas), 404, "not-found");
        problem(submit("POST", "/v1/kraal/enrollments/" + SEED_APPLICATION + "/block-account", tomas, null), 404, "not-found");
        JsonNode requests = read(get("/v1/kraal/link-requests", tomas)).path("requests");
        assertThat(values(requests, "id")).contains(SEED_REQUEST_DRAGO.toString()).doesNotContain(SEED_REQUEST_BREZO.toString());
        problem(submit("POST", "/v1/kraal/link-requests/" + SEED_REQUEST_BREZO + "/handle", tomas, null), 404, "not-found");
        JsonNode settings = read(get("/v1/kraal/settings", tomas));
        assertThat(settings.path("preview").path("id").asString()).isEqualTo(DRAGO.toString());
        assertThat(settings.toString()).doesNotContain(BREZO.toString()).doesNotContain(TROOP.toString());
        // Admitting into another group's section: that section does not exist here.
        UUID dragoApp = Ids.newId();
        Account a = newAccount();
        assertThat(app("POST", "/v1/family/enrollments", a.token(),
                childDraft(dragoApp, DRAGO, dragoLink(), "Ayoze", unique(), LocalDate.of(2016, 2, 2), null, null)).statusCode()).isEqualTo(200);
        assertThat(app("POST", "/v1/family/enrollments/" + dragoApp + "/submit", a.token(), null).statusCode()).isEqualTo(200);
        problem(submit("POST", "/v1/kraal/enrollments/" + dragoApp + "/admit", tomas, "{\"sectionId\":\"" + CUBS + "\"}"), 404, "not-found");
        // And Brezo's coordination does not see Drago's.
        String marta = session("marta", BREZO, true);
        assertThat(values(read(get("/v1/kraal/enrollments", marta)).path("enrollments"), "id")).doesNotContain(dragoApp.toString())
                .doesNotContain(SEED_APPLICATION_DRAGO.toString());
        problem(get("/v1/kraal/enrollments/" + dragoApp, marta), 404, "not-found");
        // Carmen, kraal in both: in Drago she is a cubs scouter and decides nothing; in Brezo, a family.
        problem(get("/v1/kraal/enrollments", session("carmen", DRAGO, true)), 403, "forbidden");
        problem(get("/v1/kraal/enrollments", session("carmen", BREZO, true)), 403, "forbidden");
    }

    @Test
    void another_account_reaches_none_of_my_applications() throws Exception {
        Account mine = newAccount();
        Account other = newAccount();
        UUID id = apply(mine, "Olaia", unique(), LocalDate.of(2015, 5, 15));
        JsonNode theirs = problem(app("GET", "/v1/family/enrollments/" + id, other.token(), null), 404, "not-found");
        JsonNode nobody = problem(app("GET", "/v1/family/enrollments/" + UUID.randomUUID(), other.token(), null), 404, "not-found");
        assertThat(fields(theirs)).isEqualTo(fields(nobody));
        problem(app("POST", "/v1/family/enrollments/" + id + "/submit", other.token(), null), 404, "not-found");
        problem(app("POST", "/v1/family/enrollments/" + id + "/withdraw", other.token(), null), 404, "not-found");
        // Reusing my id to save a draft of theirs: refused, my application is untouched.
        problem(app("POST", "/v1/family/enrollments", other.token(),
                childDraft(id, BREZO, null, "Otra", unique(), LocalDate.of(2015, 5, 15), null, null)), 409, "conflict");
        problem(app("POST", "/v1/family/enrollments", other.token(),
                childDraft(SEED_APPLICATION_DRAGO, DRAGO, dragoLink(), "Otra", unique(), LocalDate.of(2015, 5, 15), null, null)), 409, "conflict");
        assertThat(read(app("GET", "/v1/family/enrollments", other.token(), null)).path("enrollments").size()).isZero();
        assertThat(read(app("GET", "/v1/family/enrollments/" + id, mine.token(), null)).path("member").path("name").asString()).isEqualTo("Olaia");
        // A seed family sees only its own (none).
        assertThat(read(app("GET", "/v1/family/enrollments", session("ivan", DRAGO, false), null)).path("enrollments").toString())
                .doesNotContain(id.toString()).doesNotContain(SEED_APPLICATION_DRAGO.toString());
    }

    // --- Who has not signed in ---------------------------------------------------------------------------------------

    @Test
    void without_a_session_every_operation_is_refused() throws Exception {
        UUID x = UUID.randomUUID();
        for (String[] op : new String[][] {
                {"GET", "/v1/family/groups?text=brezo"}, {"GET", "/v1/family/groups/" + BREZO + "/public"},
                {"GET", "/v1/family/links/" + "a".repeat(22)}, {"POST", "/v1/family/link-requests"},
                {"GET", "/v1/family/enrollments"}, {"POST", "/v1/family/enrollments"}, {"GET", "/v1/family/enrollments/" + x},
                {"POST", "/v1/family/enrollments/" + x + "/submit"}, {"POST", "/v1/family/enrollments/" + x + "/withdraw"}}) {
            problem(app(op[0], op[1], null, op[0].equals("POST") ? "{}" : null), 401, "unauthenticated");
        }
        for (String[] op : new String[][] {
                {"GET", "/v1/kraal/enrollments"}, {"GET", "/v1/kraal/enrollments/" + x}, {"POST", "/v1/kraal/enrollments/" + x + "/admit"},
                {"POST", "/v1/kraal/enrollments/" + x + "/waitlist"}, {"POST", "/v1/kraal/enrollments/" + x + "/reject"},
                {"POST", "/v1/kraal/enrollments/" + x + "/block-account"}, {"GET", "/v1/kraal/settings"}, {"PUT", "/v1/kraal/settings"},
                {"POST", "/v1/kraal/settings/link"}, {"GET", "/v1/kraal/link-requests"}, {"POST", "/v1/kraal/link-requests/" + x + "/handle"}}) {
            problem(submit(op[0], op[1], null, op[0].equals("GET") ? null : "{}"), 401, "unauthenticated");
        }
        // The kraal without second factor: no.
        problem(get("/v1/kraal/enrollments", session("marta", BREZO, false)), 403, "second-factor-required");
        // Without a verified email, no draft (the applicant's email comes from the token).
        Account a = newAccount();
        String unverified = Tokens.with(a.subject(), sid(), Map.of("email", a.email(), "email_verified", false));
        problem(app("POST", "/v1/family/enrollments", unverified,
                childDraft(Ids.newId(), BREZO, null, "Ane", unique(), LocalDate.of(2015, 1, 1), null, null)), 403, "email-not-verified");
    }
}
