package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.clock.AdjustableClock;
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
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 10, second part: the families' renewal and its tracking. Each test plans and opens its own 2028–29 in Brezo
 * (after the seeded 2027–28, whose renewal is closed in the tests) and forgets it at the end, with what hangs from it:
 * renewals, signatures and memberships of that round, and the end it put to the current memberships. Seeded families
 * are used where the point is the seed (Ana and Javier, two guardians of Lucía and Mario); the rest are new families.
 * Made-up data only.
 */
class RenewalTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final ZoneId MADRID = ZoneId.of("Europe/Madrid");
    static final UUID BREZO = SeedData.group("brezo");
    static final UUID DRAGO = SeedData.group("drago");
    static final UUID LUCIA = SeedData.person("brezo", "lucia");
    static final UUID MARIO = SeedData.person("brezo", "mario");
    static final UUID HUGO = SeedData.person("brezo", "hugo");
    static final UUID NOA = SeedData.person("drago", "noa");
    static final UUID CUBS = SeedData.section("brezo", "cubs");
    static final UUID TROOP = SeedData.section("brezo", "troop");
    static final UUID ROVERS = SeedData.section("brezo", "rovers");
    static final UUID IMAGE = UUID.fromString("019af232-b280-7a30-8c20-1a2b3c4d5e01");
    static final UUID RULES = UUID.fromString("019af232-b282-7c32-8e22-3c4d5e6f7a03");
    static final UUID MARIO_DATA_CHANGE = UUID.fromString("019af232-b2a1-7a51-8b41-1a2b3c4d5e71");
    static final UUID PLANNED_DRAGO = UUID.fromString("019af232-b2c2-7b72-8d62-2b3c4d5e6fa2");
    static final String ALL_RIGHTS = "[\"view\",\"documents\",\"sign\",\"pay\",\"notices\",\"pickup\"]";

    @Autowired
    Clock clock;

    UUID round;

    @BeforeEach
    void openARoundOfThisTest() throws Exception {
        round = Ids.newId();
        String body = "{\"id\":\"" + round + "\",\"name\":\"2028–29\",\"validFrom\":\"2028-09-01\",\"validTo\":\"2029-08-31\","
                + "\"renewalDeadline\":\"" + today().plusDays(20) + "\"}";
        HttpResponse<String> planned = marta("POST", "/v1/kraal/rounds", body);
        assertThat(planned.statusCode()).as(planned.body()).isEqualTo(200);
        HttpResponse<String> opened = marta("POST", "/v1/kraal/rounds/" + round + "/open-renewal", "{\"acceptOverCapacity\":true}");
        assertThat(opened.statusCode()).as(opened.body()).isEqualTo(200);
    }

    @AfterEach
    void forgetIt() throws Exception {
        ((AdjustableClock) clock).reset();
        forget(round);
    }

    /**
     * Removes a round of a test with what hangs from it. Signatures are immutable even for the owner (a trigger), so
     * this runs as the test database's superuser with the triggers off, and only for that round.
     */
    static void forget(UUID round) throws Exception {
        String start = "(timestamp '2028-09-01 00:00' at time zone 'Europe/Madrid')";
        try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement s = c.createStatement()) {
            s.execute("set session_replication_role = replica");
            s.execute("delete from groups.renewal where round_id = '" + round + "'");
            s.execute("delete from groups.signature where round_id = '" + round + "'");
            s.execute("update groups.membership set valid_to = null where valid_to = " + start + " and person_id in"
                    + " (select person_id from groups.membership where round_id = '" + round + "')");
            s.execute("delete from groups.membership where round_id = '" + round + "'");
            s.execute("delete from groups.round_stay where round_id = '" + round + "'");
            s.execute("delete from groups.round_section where round_id = '" + round + "'");
            s.execute("delete from groups.round where id = '" + round + "'");
        }
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), MADRID);
    }

    String session(String key, UUID group) throws Exception {
        String token = Tokens.withSecondFactor(SeedData.subject(key), sid());
        set(token, group);
        return token;
    }

    void set(String token, UUID group) throws Exception {
        HttpResponse<String> r = submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + group + "\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
    }

    HttpResponse<String> marta(String method, String path, String json) throws Exception {
        return submit(method, path, session("marta", BREZO), json);
    }

    /** A seeded family account (no second factor) in that group. */
    String family(String key, UUID group) throws Exception {
        String token = Tokens.of(SeedData.subject(key), sid());
        set(token, group);
        return token;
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

    JsonNode renewal(String token) throws Exception {
        HttpResponse<String> r = app("GET", "/v1/family/renewal", token, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r).path("renewal");
    }

    static JsonNode member(JsonNode renewal, UUID id) {
        for (JsonNode m : renewal.path("members")) {
            if (m.path("member").path("id").asString().equals(id.toString())) {
                return m;
            }
        }
        throw new AssertionError("Not in the renewal: " + id + " " + renewal);
    }

    static boolean has(JsonNode renewal, UUID id) {
        for (JsonNode m : renewal.path("members")) {
            if (m.path("member").path("id").asString().equals(id.toString())) {
                return true;
            }
        }
        return false;
    }

    long version(String token, UUID member) throws Exception {
        return member(renewal(token), member).path("version").asLong();
    }

    HttpResponse<String> step(String token, UUID member, long version, String step, String answer, UUID change)
            throws Exception {
        return app("PUT", "/v1/family/renewal/members/" + member, token, "{\"version\":" + version + ",\"step\":\"" + step + "\""
                + (answer == null ? "" : ",\"answer\":\"" + answer + "\"")
                + (change == null ? "" : ",\"changeRequestId\":\"" + change + "\"") + "}");
    }

    /** Saves a step with the version in front of the app; returns the member. */
    JsonNode save(String token, UUID member, String step, String answer, UUID change) throws Exception {
        HttpResponse<String> r = step(token, member, version(token, member), step, answer, change);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    JsonNode save(String token, UUID member, String step, String answer) throws Exception {
        return save(token, member, step, answer, null);
    }

    /** Signs every consent of the new round shown to this account for the member (yes to the yes-no ones). */
    HttpResponse<String> signAll(String token, UUID member) throws Exception {
        JsonNode r = renewal(token);
        JsonNode m = member(r, member);
        List<String> items = new ArrayList<>();
        for (JsonNode c : m.path("consents")) {
            JsonNode text = text(r, c.path("versionId").asString(), c.path("wording").asString());
            items.add("{\"id\":\"" + Ids.newId() + "\",\"versionId\":\"" + text.path("versionId").asString() + "\",\"language\":\""
                    + text.path("language").asString() + "\",\"wording\":\"" + text.path("wording").asString() + "\",\"sha256\":\""
                    + text.path("sha256").asString() + "\"" + ("yes-no".equals(c.path("answerKind").asString())
                    ? ",\"answer\":\"yes\"" : "") + "}");
        }
        return app("PUT", "/v1/family/renewal/members/" + member, token, "{\"version\":" + m.path("version").asLong()
                + ",\"step\":\"consents\",\"signatures\":[" + String.join(",", items) + "]}");
    }

    static JsonNode text(JsonNode renewal, String version, String wording) {
        for (JsonNode t : renewal.path("texts")) {
            if (t.path("versionId").asString().equals(version) && t.path("wording").asString().equals(wording)) {
                return t;
            }
        }
        throw new AssertionError("No text " + version + "/" + wording);
    }

    void openHealth(String token, UUID member) throws Exception {
        HttpResponse<String> r = app("GET", "/v1/family/children/" + member + "/health", token, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
    }

    HttpResponse<String> complete(String token, UUID member) throws Exception {
        return app("POST", "/v1/family/renewal/members/" + member + "/complete", token, null);
    }

    /** Everything but completing: decision, data, the health record opened and confirmed, documents and consents. */
    void allSteps(String token, UUID member) throws Exception {
        save(token, member, "decision", "continues");
        save(token, member, "data", "unchanged");
        openHealth(token, member);
        save(token, member, "health", "unchanged");
        save(token, member, "documents", "later");
        HttpResponse<String> signed = signAll(token, member);
        assertThat(signed.statusCode()).as(signed.body()).isEqualTo(200);
    }

    JsonNode tracking(String token) throws Exception {
        HttpResponse<String> r = get("/v1/kraal/rounds/" + round + "/tracking", token);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    static JsonNode tracked(JsonNode tracking, UUID member) {
        for (JsonNode s : tracking.path("sections")) {
            for (JsonNode m : s.path("members")) {
                if (m.path("id").asString().equals(member.toString())) {
                    return m;
                }
            }
        }
        return null;
    }

    record Account(String subject, String email, String token) {
    }

    Account newAccount() throws Exception {
        String subject = UUID.randomUUID().toString();
        String email = "ren-" + subject.substring(0, 8) + "@example.com";
        String token = Tokens.with(subject, sid(), Map.of("email", email, "email_verified", true));
        HttpResponse<String> r = submit("POST", "/v1/accounts", token,
                "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return new Account(subject, email, token);
    }

    record Registered(List<UUID> members, UUID mother, UUID father, String surnames) {
    }

    /**
     * Manual registration by the secretary of children with two guardians: the mother with every right, the father
     * with those given.
     */
    Registered registration(String fatherRights, String... births) throws Exception {
        UUID mother = Ids.newId();
        UUID father = Ids.newId();
        String surnames = "Renueva " + mother.toString().substring(24);
        List<UUID> members = new ArrayList<>();
        String[] names = {"Alba", "Bruno", "Celia"};
        for (int i = 0; i < births.length; i++) {
            UUID member = Ids.newId();
            int age = LocalDate.now(MADRID).getYear() - LocalDate.parse(births[i]).getYear();
            UUID section = age >= 17 ? ROVERS : age >= 12 ? TROOP : CUBS;
            String body = "{\"id\":\"" + member + "\",\"name\":\"" + names[i] + "\",\"surnames\":\"" + surnames + "\",\"birthDate\":\""
                    + births[i] + "\",\"sectionId\":\"" + section + "\",\"guardians\":[{\"id\":\"" + mother + "\",\"name\":\"Madre\","
                    + "\"surnames\":\"" + surnames + "\",\"relationship\":\"mother\",\"rights\":" + ALL_RIGHTS + "},{\"id\":\"" + father
                    + "\",\"name\":\"Padre\",\"surnames\":\"" + surnames + "\",\"relationship\":\"father\",\"rights\":" + fatherRights + "}]}";
            HttpResponse<String> r = submit("POST", "/v1/kraal/members", session("pablo", BREZO), body);
            assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
            members.add(member);
        }
        return new Registered(members, mother, father, surnames);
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

    String asOwner(String sql) throws Exception {
        return as("groups_owner", BREZO, sql);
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

    String count(String sql) throws Exception {
        return asOwner("select count(*) from groups." + sql);
    }

    JsonNode home(String token) throws Exception {
        HttpResponse<String> r = app("GET", "/v1/family/home", token, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    static List<JsonNode> renewalItems(JsonNode home) {
        List<JsonNode> r = new ArrayList<>();
        home.path("pending").path("items").forEach(i -> {
            if ("renewal".equals(i.path("kind").asString())) {
                r.add(i);
            }
        });
        return r;
    }

    // --- What the family sees --------------------------------------------------------------------------------

    @Test
    void the_family_sees_the_section_of_the_new_round_and_not_how_it_was_worked_out() throws Exception {
        String ana = family("ana", BREZO);
        JsonNode r = renewal(ana);
        assertThat(r.path("roundId").asString()).isEqualTo(round.toString());
        assertThat(r.path("deadline").asString()).isEqualTo(today().plusDays(20).toString());
        assertThat(r.path("open").asBoolean()).isTrue();
        assertThat(r.path("members")).hasSize(2);
        // Born in 2017: in 2028–29 he is 11 and still in the cubs. Lucía (2014) is 14: troop.
        JsonNode mario = member(r, MARIO);
        assertThat(mario.path("to").path("type").asString()).isEqualTo("cubs");
        assertThat(mario.path("from").path("type").asString()).isEqualTo("cubs");
        assertThat(member(r, LUCIA).path("to").path("type").asString()).isEqualTo("troop");
        assertThat(mario.path("status").asString()).isEqualTo("pending");
        assertThat(mario.path("version").asInt()).isZero();
        assertThat(mario.path("currentStep").asString()).isEqualTo("decision");
        assertThat(mario.path("missing").toString()).contains("decision", "data", "health", "consents");
        assertThat(mario.path("canAct").asBoolean()).isTrue();
        assertThat(mario.path("canSign").asBoolean()).isTrue();
        // Siblings: their common data is confirmed once.
        assertThat(mario.path("sharedWith").toString()).contains(LUCIA.toString());
        // Consents are not carried over: Lucía's image rights of 2026–27 do not count for the new round.
        assertThat(member(r, LUCIA).path("consents")).hasSize(2);
        member(r, LUCIA).path("consents").forEach(c -> assertThat(c.path("answer").isMissingNode()).isTrue());
        assertThat(r.path("texts").size()).isGreaterThanOrEqualTo(2);
        // The result, never the calculation nor the coordination's reasons.
        assertThat(r.toString()).doesNotContain("roundAge").doesNotContain("stays").doesNotContain("outcome")
                .doesNotContain("renewalOpenedBy");
        // Carmen sees only Hugo; Iván, in Drago, only Noa and Drago's renewal with Iván's seeded steps.
        JsonNode carmen = renewal(family("carmen", BREZO));
        assertThat(carmen.path("members")).hasSize(1);
        assertThat(has(carmen, HUGO)).isTrue();
        JsonNode drago = renewal(family("ivan", DRAGO));
        assertThat(drago.path("roundId").asString()).isEqualTo(PLANNED_DRAGO.toString());
        assertThat(has(drago, NOA)).isTrue();
        assertThat(member(drago, NOA).path("steps").path("decision").path("by").path("name").asString()).isEqualTo("Iván");
        assertThat(member(drago, NOA).path("status").asString()).isEqualTo("in_progress");
    }

    @Test
    void whoever_is_over_the_rovers_age_is_not_in_the_family_renewal() throws Exception {
        // 22 in 2028–29: the coordination resolves it, the family sees no renewal.
        Registered f = registration(ALL_RIGHTS, LocalDate.now(MADRID).minusYears(20).withDayOfYear(1).toString());
        String mother = link(f.mother(), newAccount());
        HttpResponse<String> r = app("GET", "/v1/family/renewal", mother, null);
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(read(r).path("renewal").isMissingNode()).isTrue();
        problem(step(mother, f.members().get(0), 0, "decision", "continues", null), 404, "not-found");
        assertThat(renewalItems(home(mother))).isEmpty();
    }

    // --- Steps, versions and two guardians -------------------------------------------------------------------

    @Test
    void closing_the_app_at_step_4_and_coming_back_the_next_day_goes_on_at_step_4() throws Exception {
        Registered f = registration(ALL_RIGHTS, "2016-02-02");
        UUID m = f.members().get(0);
        String mother = link(f.mother(), newAccount());
        JsonNode saved = save(mother, m, "decision", "continues");
        assertThat(saved.path("status").asString()).isEqualTo("in_progress");
        assertThat(saved.path("version").asInt()).isEqualTo(1);
        saved = save(mother, m, "data", "unchanged");
        assertThat(saved.path("currentStep").asString()).isEqualTo("health");
        assertThat(asOwner("select current_step from groups.renewal where member_id = '" + m + "'")).isEqualTo("health");

        ((AdjustableClock) clock).set(clock.instant().plusSeconds(86_400));
        JsonNode next = member(renewal(mother), m);
        assertThat(next.path("currentStep").asString()).isEqualTo("health");
        assertThat(next.path("steps").path("decision").path("answer").asString()).isEqualTo("continues");
        assertThat(next.path("steps").path("data").path("by").path("name").asString()).isEqualTo("Madre");
        assertThat(next.path("steps").path("data").path("by").path("capacity").asString()).isEqualTo("guardian");
        assertThat(next.path("steps").path("health").isMissingNode()).isTrue();
        assertThat(next.path("version").asInt()).isEqualTo(2);
        assertThat(next.path("steps").path("data").path("by").path("isMe").asBoolean()).isTrue();
    }

    @Test
    void two_guardians_at_once_duplicate_nothing_and_nobody_loses_what_they_wrote_without_notice() throws Exception {
        String ana = family("ana", BREZO);
        String javier = family("javier", BREZO);
        // Both start Lucía's renewal at once from version 0: one row; the one who comes second gets a 409.
        List<CompletableFuture<HttpResponse<String>>> calls = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            calls.add(CompletableFuture.supplyAsync(() -> call(() -> step(ana, LUCIA, 0, "decision", "continues", null))));
            calls.add(CompletableFuture.supplyAsync(() -> call(() -> step(javier, LUCIA, 0, "decision", "continues", null))));
        }
        int ok = 0;
        int changed = 0;
        for (CompletableFuture<HttpResponse<String>> c : calls) {
            HttpResponse<String> r = c.join();
            if (r.statusCode() == 200) {
                ok++;
            } else {
                assertThat(problem(r, 409, "renewal-changed").path("version").asInt()).isEqualTo(1);
                changed++;
            }
        }
        assertThat(ok).isGreaterThanOrEqualTo(1);
        assertThat(ok + changed).isEqualTo(8);
        assertThat(count("renewal where round_id = '" + round + "' and member_id = '" + LUCIA + "'")).isEqualTo("1");
        assertThat(asOwner("select version from groups.renewal where round_id = '" + round + "' and member_id = '" + LUCIA + "'"))
                .isEqualTo("1");
        // The one who lost reads again and sees who decided, with their name.
        JsonNode seen = member(renewal(javier), LUCIA);
        String who = seen.path("steps").path("decision").path("by").path("name").asString();
        assertThat(who).isIn("Ana", "Javier");
        // Javier saves the data with the version he now has; Ana, with the old one, is told instead of overwriting.
        assertThat(save(javier, LUCIA, "data", "unchanged").path("version").asInt()).isEqualTo(2);
        JsonNode stale = problem(step(ana, LUCIA, 1, "data", "changed", MARIO_DATA_CHANGE), 409, "renewal-changed");
        assertThat(stale.path("version").asInt()).isEqualTo(2);
        // Repeating exactly what was saved, from the same account, is not a conflict (a retry).
        assertThat(step(javier, LUCIA, 1, "data", "unchanged", null).statusCode()).isEqualTo(200);
        assertThat(member(renewal(ana), LUCIA).path("steps").path("data").path("by").path("name").asString()).isEqualTo("Javier");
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

    @Test
    void every_step_checks_its_answer() throws Exception {
        String ana = family("ana", BREZO);
        JsonNode bad = problem(app("PUT", "/v1/family/renewal/members/" + MARIO, ana, "{\"step\":\"decision\",\"answer\":\"maybe\"}"),
                400, "invalid-request");
        assertThat(bad.path("fields").toString()).contains("version", "answer");
        problem(app("PUT", "/v1/family/renewal/members/" + MARIO, ana, "{\"version\":0,\"step\":\"payment\"}"), 400,
                "invalid-request");
        problem(step(ana, MARIO, 0, "data", "changed", null), 400, "invalid-request");
        problem(step(ana, MARIO, 0, "data", "unchanged", MARIO_DATA_CHANGE), 400, "invalid-request");
        problem(step(ana, MARIO, 0, "documents", "unchanged", null), 400, "invalid-request");
        problem(app("PUT", "/v1/family/renewal/members/" + MARIO, ana, "{\"version\":0,\"step\":\"consents\"}"), 400,
                "invalid-request");
        // A change that is not the member's, or does not exist.
        problem(step(ana, LUCIA, 0, "data", "changed", MARIO_DATA_CHANGE), 400, "invalid-request");
        problem(step(ana, MARIO, 0, "health", "changed", Ids.newId()), 400, "invalid-request");
        assertThat(count("renewal where round_id = '" + round + "'")).isEqualTo("0");
    }

    // --- Health, consents and completing ---------------------------------------------------------------------

    @Test
    void completing_needs_every_step_but_documents_and_gives_the_membership_of_the_new_round() throws Exception {
        String ana = family("ana", BREZO);
        JsonNode missing = problem(complete(ana, MARIO), 409, "renewal-incomplete");
        assertThat(missing.path("missing").toString()).contains("decision", "data", "health", "consents");
        save(ana, MARIO, "decision", "continues");
        // Renewing does not wait for the group to approve the changes sent: the seeded change of Mario is still open.
        save(ana, MARIO, "data", "changed", MARIO_DATA_CHANGE);
        // The health record is confirmed only after opening it during the renewal.
        JsonNode notOpened = problem(step(ana, MARIO, version(ana, MARIO), "health", "unchanged", null), 409,
                "health-record-not-opened");
        assertThat(notOpened.path("memberId").asString()).isEqualTo(MARIO.toString());
        assertThat(member(renewal(ana), MARIO).path("healthOpened").asBoolean()).isFalse();
        openHealth(ana, MARIO);
        assertThat(member(renewal(ana), MARIO).path("healthOpened").asBoolean()).isTrue();
        JsonNode health = save(ana, MARIO, "health", "unchanged");
        assertThat(health.path("currentStep").asString()).isEqualTo("documents");
        assertThat(health.toString()).doesNotContain("allergy").doesNotContain("Polen");
        assertThat(problem(complete(ana, MARIO), 409, "renewal-incomplete").path("missing").toString())
                .isEqualTo("[\"consents\"]");
        HttpResponse<String> signed = signAll(ana, MARIO);
        assertThat(signed.statusCode()).as(signed.body()).isEqualTo(200);
        assertThat(read(signed).path("currentStep").asString()).isEqualTo("documents");
        assertThat(read(signed).path("missing")).isEmpty();
        String before = asOwner("select id from groups.membership where person_id = '" + MARIO + "' and valid_to is null");

        HttpResponse<String> done = complete(ana, MARIO);
        assertThat(done.statusCode()).as(done.body()).isEqualTo(200);
        JsonNode m = read(done);
        assertThat(m.path("status").asString()).isEqualTo("completed");
        assertThat(m.path("completedBy").path("name").asString()).isEqualTo("Ana");
        assertThat(m.path("completedBy").path("capacity").asString()).isEqualTo("guardian");
        // A membership in the new round, in the section shown, from its start; the current one ends that day, kept.
        assertThat(asOwner("select section_id || ' ' || (valid_from = timestamp '2028-09-01 00:00' at time zone 'Europe/Madrid')"
                + " from groups.membership where round_id = '" + round + "' and person_id = '" + MARIO + "'"))
                .isEqualTo(CUBS + " true");
        assertThat(asOwner("select (valid_to = timestamp '2028-09-01 00:00' at time zone 'Europe/Madrid') from groups.membership"
                + " where id = '" + before + "'")).isEqualTo("t");
        assertThat(count("outbox where type = 'groups.renewal-completed.v1' and envelope::text like '%" + MARIO + "%' and envelope::text like '%"
                + round + "%'")).isEqualTo("1");
        assertThat(asOwner("select envelope::text from groups.outbox where type = 'groups.renewal-completed.v1' and envelope::text"
                + " like '%" + round + "%'")).doesNotContain("Mario").doesNotContain("Ana");
        // Today he is still in his section of the open round.
        assertThat(read(app("GET", "/v1/family/children", ana, null)).toString()).contains(CUBS.toString());

        // Completing again changes nothing; the steps and «stays this year» no longer change.
        assertThat(complete(ana, MARIO).statusCode()).isEqualTo(200);
        assertThat(count("membership where round_id = '" + round + "' and person_id = '" + MARIO + "'")).isEqualTo("1");
        assertThat(count("outbox where type = 'groups.renewal-completed.v1' and envelope::text like '%" + MARIO + "%' and envelope::text like '%"
                + round + "%'")).isEqualTo("1");
        problem(step(ana, MARIO, version(ana, MARIO), "documents", "reviewed", null), 409, "renewal-already-completed");
        problem(marta("PUT", "/v1/kraal/rounds/" + round + "/members/" + MARIO + "/stay", "{\"stays\":true}"), 409,
                "renewal-already-completed");
        // The coordination's preview shows him where he was renewed to.
        JsonNode preview = read(marta("GET", "/v1/kraal/rounds/" + round, null));
        boolean found = false;
        for (JsonNode p : preview.path("preview").path("members")) {
            if (p.path("id").asString().equals(MARIO.toString())) {
                assertThat(p.path("to").path("id").asString()).isEqualTo(CUBS.toString());
                found = true;
            }
        }
        assertThat(found).isTrue();
    }

    @Test
    void the_consents_are_signed_again_for_the_new_round_and_the_same_text_for_both_children() throws Exception {
        String ana = family("ana", BREZO);
        String earlier = count("signature where member_id = '" + LUCIA + "'");
        JsonNode r = renewal(ana);
        JsonNode lucia = member(r, LUCIA);
        JsonNode mario = member(r, MARIO);
        // The same text (version and wording) for both: the app signs it once and sends it for each child.
        assertThat(lucia.path("consents").toString()).isEqualTo(mario.path("consents").toString());
        for (UUID child : List.of(LUCIA, MARIO)) {
            HttpResponse<String> s = signAll(ana, child);
            assertThat(s.statusCode()).as(s.body()).isEqualTo(200);
            JsonNode signed = read(s);
            signed.path("consents").forEach(c -> {
                assertThat(c.path("answer").asString()).isIn("signed", "yes");
                assertThat(c.path("by").path("name").asString()).isEqualTo("Ana");
            });
        }
        assertThat(count("signature where round_id = '" + round + "' and member_id in ('" + LUCIA + "', '" + MARIO + "')"))
                .isEqualTo("4");
        // The signatures of the current round are kept as they were.
        assertThat(count("signature where member_id = '" + LUCIA + "' and round_id <> '" + round + "'")).isEqualTo(earlier);
        assertThat(count("outbox where type = 'groups.document-signed.v1' and envelope::text like '%" + round + "%'"))
                .isEqualTo("4");
        // A text that is not the one shown is refused; retrying the same signatures is not a conflict.
        JsonNode t = r.path("texts").get(0);
        problem(app("PUT", "/v1/family/renewal/members/" + LUCIA, ana, "{\"version\":" + version(ana, LUCIA)
                + ",\"step\":\"consents\",\"signatures\":[{\"id\":\"" + Ids.newId() + "\",\"versionId\":\"" + t.path("versionId")
                .asString() + "\",\"language\":\"es-ES\",\"wording\":\"guardian\",\"sha256\":\"" + "0".repeat(64) + "\",\"answer\":"
                + "\"yes\"}]}"), 400, "text-mismatch");
    }

    @Test
    void a_guardian_without_the_sign_right_goes_as_far_as_they_can_and_knows_who_finishes() throws Exception {
        Registered f = registration("[\"view\",\"documents\",\"notices\"]", "2016-03-03");
        UUID m = f.members().get(0);
        String father = link(f.father(), newAccount());
        JsonNode seen = member(renewal(father), m);
        assertThat(seen.path("canAct").asBoolean()).isTrue();
        assertThat(seen.path("canSign").asBoolean()).isFalse();
        assertThat(seen.path("whoCanSign").toString()).contains("Madre " + f.surnames()).doesNotContain("Padre");
        save(father, m, "decision", "continues");
        save(father, m, "data", "unchanged");
        openHealth(father, m);
        save(father, m, "health", "unchanged");
        assertThat(problem(signAll(father, m), 403, "missing-right").path("right").asString()).isEqualTo("sign");
        assertThat(problem(complete(father, m), 409, "renewal-incomplete").path("missing").toString()).isEqualTo("[\"consents\"]");
        // The pending item stays for him: he can still complete once the mother signs.
        assertThat(renewalItems(home(father))).hasSize(1);
        String mother = link(f.mother(), newAccount());
        JsonNode hers = member(renewal(mother), m);
        assertThat(hers.path("steps").path("health").path("by").path("name").asString()).isEqualTo("Padre");
        assertThat(hers.path("currentStep").asString()).isEqualTo("documents");
        assertThat(signAll(mother, m).statusCode()).isEqualTo(200);
        HttpResponse<String> done = complete(father, m);
        assertThat(done.statusCode()).as(done.body()).isEqualTo(200);
        assertThat(read(done).path("consents").get(0).path("by").path("name").asString()).isEqualTo("Madre");
        assertThat(renewalItems(home(father))).isEmpty();
        assertThat(renewalItems(home(mother))).isEmpty();
    }

    @Test
    void from_18_to_21_the_member_or_the_family_renews_and_turning_18_halfway_does_not_interrupt_it() throws Exception {
        LocalDate today = LocalDate.now(MADRID);
        Registered f = registration(ALL_RIGHTS, today.minusYears(18).plusDays(1).toString());
        UUID m = f.members().get(0);
        String mother = link(f.mother(), newAccount());
        assertThat(save(mother, m, "decision", "continues").path("steps").path("decision").path("by").path("capacity").asString())
                .isEqualTo("guardian");
        save(mother, m, "data", "unchanged");

        // Midnight passes (group time): he is 18, links his own account and goes on with the same renewal.
        ((AdjustableClock) clock).set(today.plusDays(1).atTime(0, 5).atZone(MADRID).toInstant());
        String he = link(m, newAccount());
        JsonNode mine = member(renewal(he), m);
        assertThat(mine.path("isMe").asBoolean()).isTrue();
        assertThat(mine.path("to").path("type").asString()).isEqualTo("rovers");
        assertThat(mine.path("version").asInt()).isEqualTo(2);
        assertThat(mine.path("steps").path("data").path("by").path("name").asString()).isEqualTo("Madre");
        assertThat(app("GET", "/v1/family/me/health", he, null).statusCode()).isEqualTo(200);
        JsonNode health = save(he, m, "health", "unchanged");
        assertThat(health.path("steps").path("health").path("by").path("capacity").asString()).isEqualTo("holder");
        assertThat(health.path("steps").path("health").path("by").path("isMe").asBoolean()).isTrue();
        // His mother goes on acting for him (D2), now on his behalf, in the same renewal.
        JsonNode docs = save(mother, m, "documents", "reviewed");
        assertThat(docs.path("steps").path("documents").path("by").path("capacity").asString()).isEqualTo("on-behalf");
        assertThat(count("renewal where round_id = '" + round + "' and member_id = '" + m + "'")).isEqualTo("1");
        assertThat(signAll(he, m).statusCode()).isEqualTo(200);
        HttpResponse<String> done = complete(he, m);
        assertThat(done.statusCode()).as(done.body()).isEqualTo(200);
        assertThat(read(done).path("completedBy").path("capacity").asString()).isEqualTo("holder");
        assertThat(count("membership where round_id = '" + round + "' and person_id = '" + m + "' and section_id = '" + ROVERS + "'"))
                .isEqualTo("1");
    }

    // --- Not continuing, tracking and the home ---------------------------------------------------------------

    @Test
    void not_continuing_is_an_option_without_insisting_reversible_and_reaches_the_secretary() throws Exception {
        String carmen = family("carmen", BREZO);
        String pablo = session("pablo", BREZO);
        int before = notContinuing(pablo);
        assertThat(renewalItems(home(carmen))).hasSize(1);
        JsonNode no = save(carmen, HUGO, "decision", "not-continuing");
        assertThat(no.path("status").asString()).isEqualTo("not_continuing");
        assertThat(no.path("currentStep").asString()).isEqualTo("summary");
        // It does not withdraw anybody: no membership changes, and the family is not asked again.
        assertThat(count("membership where person_id = '" + HUGO + "' and valid_to is null")).isEqualTo("1");
        assertThat(problem(complete(carmen, HUGO), 409, "renewal-incomplete").path("missing").toString()).contains("decision");
        assertThat(renewalItems(home(carmen))).isEmpty();
        // The secretary sees it in her summary and in the tracking (only those who do not continue).
        assertThat(notContinuing(pablo)).isEqualTo(before + 1);
        JsonNode area = area(pablo);
        assertThat(area.path("inbox").path("name").asString()).isEqualTo("renewal-tracking");
        assertThat(area.path("inbox").path("filter").path("roundId").asString()).isEqualTo(round.toString());
        JsonNode secretary = tracking(pablo);
        assertThat(secretary.path("fullView").asBoolean()).isFalse();
        assertThat(tracked(secretary, HUGO).path("status").asString()).isEqualTo("not_continuing");
        assertThat(tracked(secretary, MARIO)).isNull();
        secretary.path("sections").forEach(s -> s.path("members")
                .forEach(x -> assertThat(x.path("status").asString()).isEqualTo("not_continuing")));
        // Reversible: back to continuing.
        JsonNode yes = save(carmen, HUGO, "decision", "continues");
        assertThat(yes.path("status").asString()).isEqualTo("in_progress");
        assertThat(notContinuing(pablo)).isEqualTo(before);
        assertThat(renewalItems(home(carmen))).hasSize(1);
    }

    int notContinuing(String token) throws Exception {
        return area(token).path("count").asInt();
    }

    JsonNode area(String token) throws Exception {
        HttpResponse<String> r = get("/v1/kraal/summary", token);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        for (JsonNode a : read(r).path("areas")) {
            if (a.path("key").asString().equals("renewal-not-continuing")) {
                return a;
            }
        }
        throw new AssertionError("No area in " + r.body());
    }

    @Test
    void the_coordination_follows_the_renewal_by_section_of_the_new_round() throws Exception {
        String ana = family("ana", BREZO);
        save(ana, LUCIA, "decision", "continues");
        allSteps(ana, MARIO);
        assertThat(complete(ana, MARIO).statusCode()).isEqualTo(200);
        save(family("carmen", BREZO), HUGO, "decision", "not-continuing");
        JsonNode t = tracking(session("marta", BREZO));
        assertThat(t.path("fullView").asBoolean()).isTrue();
        assertThat(t.path("roundId").asString()).isEqualTo(round.toString());
        assertThat(tracked(t, MARIO).path("status").asString()).isEqualTo("completed");
        assertThat(tracked(t, MARIO).path("completedAt").isMissingNode()).isFalse();
        assertThat(tracked(t, LUCIA).path("status").asString()).isEqualTo("in_progress");
        assertThat(tracked(t, HUGO).path("status").asString()).isEqualTo("not_continuing");
        // Counts per section add up, and the totals are their sum; never an answer of the family.
        int renewed = 0;
        int members = 0;
        for (JsonNode s : t.path("sections")) {
            JsonNode c = s.path("counts");
            int sum = c.path("renewed").asInt() + c.path("inProgress").asInt() + c.path("notStarted").asInt()
                    + c.path("notContinuing").asInt();
            assertThat(s.path("members").size()).isEqualTo(sum);
            renewed += c.path("renewed").asInt();
            members += sum;
            if (s.path("section").path("id").asString().equals(CUBS.toString())) {
                assertThat(s.path("members").toString()).contains(MARIO.toString());
            }
            if (s.path("section").path("id").asString().equals(TROOP.toString())) {
                assertThat(s.path("members").toString()).contains(LUCIA.toString(), HUGO.toString());
            }
        }
        assertThat(t.path("totals").path("renewed").asInt()).isEqualTo(renewed);
        assertThat(renewed).isGreaterThanOrEqualTo(1);
        assertThat(members).isGreaterThanOrEqualTo(4);
        assertThat(t.toString()).doesNotContain("unchanged").doesNotContain("\"steps\"");
        // A round whose renewal is not open has nothing to track: the seeded 2027–28 is planned and closed.
        problem(get("/v1/kraal/rounds/" + UUID.fromString("019af232-b2c1-7a71-8c61-1a2b3c4d5e91") + "/tracking",
                session("marta", BREZO)), 409, "renewal-not-open");
        problem(get("/v1/kraal/rounds/" + Ids.newId() + "/tracking", session("marta", BREZO)), 404, "not-found");
    }

    @Test
    void the_home_shows_one_row_per_round_with_the_children_and_its_deadline() throws Exception {
        String ana = family("ana", BREZO);
        List<JsonNode> items = renewalItems(home(ana));
        assertThat(items).hasSize(1);
        JsonNode i = items.get(0);
        assertThat(i.path("members")).hasSize(2);
        assertThat(i.path("mandatory").asBoolean()).isTrue();
        assertThat(i.path("deadline").asString()).isEqualTo(today().plusDays(20).toString());
        assertThat(i.path("target").path("screen").asString()).isEqualTo("renewal");
        assertThat(i.path("target").path("referenceId").asString()).isEqualTo(round.toString());
        // Filtered by one child, only that one; a guardian who can only view does not get it.
        HttpResponse<String> lucia = app("GET", "/v1/family/home?memberId=" + LUCIA, ana, null);
        assertThat(renewalItems(read(lucia)).get(0).path("members")).hasSize(1);
        Registered f = registration("[\"view\",\"notices\"]", "2016-04-04");
        String father = link(f.father(), newAccount());
        assertThat(renewalItems(home(father))).isEmpty();
        assertThat(member(renewal(father), f.members().get(0)).path("canAct").asBoolean()).isFalse();
        problem(step(father, f.members().get(0), 0, "decision", "continues", null), 403, "missing-right");
        // Iván, in Drago, sees Drago's renewal; never Brezo's.
        JsonNode ivan = home(family("ivan", DRAGO));
        renewalItems(ivan).forEach(x -> assertThat(x.path("target").path("referenceId").asString()).isEqualTo(PLANNED_DRAGO.toString()));
    }

    // --- Isolation, permissions and deadline -----------------------------------------------------------------

    @Test
    void another_group_never_sees_or_touches_a_renewal() throws Exception {
        String ana = family("ana", BREZO);
        save(ana, LUCIA, "decision", "continues");
        String ivan = family("ivan", DRAGO);
        JsonNode drago = renewal(ivan);
        assertThat(drago.toString()).doesNotContain(LUCIA.toString()).doesNotContain(MARIO.toString());
        problem(step(ivan, LUCIA, 1, "data", "unchanged", null), 404, "not-found");
        problem(complete(ivan, LUCIA), 404, "not-found");
        // The kraal of Drago cannot track Brezo's round, nor Brezo's Drago's.
        problem(get("/v1/kraal/rounds/" + round + "/tracking", session("tomas", DRAGO)), 404, "not-found");
        problem(get("/v1/kraal/rounds/" + PLANNED_DRAGO + "/tracking", session("marta", BREZO)), 404, "not-found");
        JsonNode dragoTracking = read(get("/v1/kraal/rounds/" + PLANNED_DRAGO + "/tracking", session("tomas", DRAGO)));
        assertThat(dragoTracking.toString()).doesNotContain(LUCIA.toString()).contains(NOA.toString());
        // Straight to the database with the application role: no row of the other group.
        assertThat(as("groups_app", DRAGO, "select count(*) from groups.renewal where round_id = '" + round + "'")).isEqualTo("0");
        assertThat(as("groups_app", BREZO, "select count(*) from groups.renewal where round_id = '" + PLANNED_DRAGO + "'"))
                .isEqualTo("0");
        // Another family of Brezo: not hers.
        problem(step(family("carmen", BREZO), LUCIA, 1, "data", "unchanged", null), 404, "not-found");
    }

    @Test
    void only_the_coordination_and_the_secretary_track_and_only_families_renew() throws Exception {
        String path = "/v1/kraal/rounds/" + round + "/tracking";
        assertThat(get(path, session("marta", BREZO)).statusCode()).isEqualTo(200);
        assertThat(get(path, session("pablo", BREZO)).statusCode()).isEqualTo(200);
        for (String nobody : List.of("irene", "raul", "elena")) {
            problem(get(path, session(nobody, BREZO)), 403, "forbidden");
        }
        // A family person with the second step, and the coordination without it.
        problem(get(path, session("ana", BREZO)), 403, "forbidden");
        String martaWithoutSecondStep = Tokens.of(SeedData.subject("marta"), sid());
        set(martaWithoutSecondStep, BREZO);
        problem(get(path, martaWithoutSecondStep), 403, "second-factor-required");
        assertThat(get(path, null).statusCode()).isEqualTo(401);
        // The family operations need a session; the kraal people are nobody's family.
        assertThat(app("GET", "/v1/family/renewal", null, null).statusCode()).isEqualTo(401);
        assertThat(step(null, MARIO, 0, "decision", "continues", null).statusCode()).isEqualTo(401);
        assertThat(complete(null, MARIO).statusCode()).isEqualTo(401);
        String marta = session("marta", BREZO);
        assertThat(read(app("GET", "/v1/family/renewal", marta, null)).path("renewal").isMissingNode()).isTrue();
        problem(step(marta, MARIO, 0, "decision", "continues", null), 404, "not-found");
        problem(complete(marta, MARIO), 404, "not-found");
    }

    @Test
    void after_the_deadline_nothing_is_saved_and_what_was_saved_is_kept() throws Exception {
        String ana = family("ana", BREZO);
        save(ana, MARIO, "decision", "continues");
        ((AdjustableClock) clock).set(today().plusDays(21).atTime(9, 0).atZone(MADRID).toInstant());
        JsonNode r = renewal(ana);
        assertThat(r.path("open").asBoolean()).isFalse();
        assertThat(member(r, MARIO).path("steps").path("decision").path("answer").asString()).isEqualTo("continues");
        problem(step(ana, MARIO, 1, "data", "unchanged", null), 409, "renewal-closed");
        problem(complete(ana, MARIO), 409, "renewal-closed");
        assertThat(renewalItems(home(ana))).isEmpty();
    }

    static String list(List<String> items) {
        return items.stream().collect(Collectors.joining(","));
    }
}
