package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.TestSetup;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.clock.AdjustableClock;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.encryption.FieldEncryption;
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
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HexFormat;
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
 * Package 08, second part: update periods. Every test opens its own period, so the seeded answers and those of other
 * tests do not count; the families are new (admitted into Brezo's troop) except where the seed is the point (two
 * guardians, the holder, another group). Made-up data only.
 */
class UpdatePeriodTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final UUID BREZO = SeedData.group("brezo");
    static final UUID DRAGO = SeedData.group("drago");
    static final String ALL_RIGHTS = "[\"view\",\"documents\",\"sign\",\"pay\",\"notices\",\"pickup\"]";
    static final UUID LUCIA = SeedData.person("brezo", "lucia");
    static final UUID MARIO = SeedData.person("brezo", "mario");
    static final UUID SOFIA = SeedData.person("brezo", "sofia");
    static final UUID HUGO = SeedData.person("brezo", "hugo");
    static final UUID NOA = SeedData.person("drago", "noa");
    static final UUID TROOP = SeedData.section("brezo", "troop");
    static final UUID CUBS = SeedData.section("brezo", "cubs");
    static final UUID ROVERS = SeedData.section("brezo", "rovers");
    static final UUID SEEDED_BREZO = UUID.fromString("019af232-b2b1-7a61-8b51-1a2b3c4d5e81");
    static final UUID SEEDED_DRAGO = UUID.fromString("019af232-b2b3-7c63-8d53-3c4d5e6f7a83");
    static final String UNCHANGED = "{\"data\":\"unchanged\",\"guardians\":\"unchanged\",\"documents\":\"unchanged\",\"health\":\"unchanged\"}";

    @Autowired
    Clock clock;

    @Autowired
    TestSetup.RecordingEmail emails;
    @Autowired
    app.mikraal.platform.outbox.Dispatcher dispatcher;
    @Autowired
    app.mikraal.activities.api.NotificationQueue queue;
    @Autowired
    FieldEncryption encryption;

    @AfterEach
    void resetClock() {
        ((AdjustableClock) clock).reset();
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    record Family(String token, UUID member, String surnames, String email) {
    }

    static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    HttpResponse<String> app(String method, String path, String token, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .method(method, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json))
                .header("Content-Type", "application/json").header("Mikraal-App", "1.0.0");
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

    /** A new account applies for a child in Brezo's troop and Irene admits it with those rights. */
    Family family(String rights) throws Exception {
        String subject = UUID.randomUUID().toString();
        String email = "period-" + subject.substring(0, 8) + "@example.com";
        String token = Tokens.with(subject, sid(), Map.of("email", email, "email_verified", true));
        HttpResponse<String> created = submit("POST", "/v1/accounts", token,
                "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}");
        assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
        String surnames = "Periodo " + subject.substring(0, 6);
        UUID member = enroll(token, surnames, rights);
        set(token, BREZO);
        return new Family(token, member, surnames, email);
    }

    /** One more child of the same family, admitted into the troop. */
    UUID enroll(String token, String surnames, String rights) throws Exception {
        UUID id = Ids.newId();
        String draft = "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO + "\",\"forWhom\":\"child\",\"member\":{\"name\":\"Nora\","
                + "\"surnames\":\"" + surnames + "\",\"birthDate\":\"2013-04-04\"},\"guardians\":[{\"name\":\"Padre\",\"surnames\":\""
                + surnames + "\",\"relationship\":\"father\",\"isMe\":true}],\"emergencyContact\":{\"name\":\"Tía\","
                + "\"phone\":\"+34 600 000 000\"}}";
        assertThat(app("POST", "/v1/family/enrollments", token, draft).statusCode()).isEqualTo(200);
        assertThat(app("POST", "/v1/family/enrollments/" + id + "/submit", token, null).statusCode()).isEqualTo(200);
        HttpResponse<String> admitted = submit("POST", "/v1/kraal/enrollments/" + id + "/admit", session("irene", BREZO),
                "{\"rights\":[{\"index\":0,\"rights\":" + rights + "}]}");
        assertThat(admitted.statusCode()).as(admitted.body()).isEqualTo(200);
        return UUID.fromString(read(admitted).path("memberId").asString());
    }

    /** The reminders of update periods sent to that address (the enrollment emails do not count). */
    List<EmailChannel.Email> reminders(String address) {
        return emails.to(address).stream().filter(e -> e.subject().startsWith("Recuerda revisar")).toList();
    }

    /** Package 11: the queue takes them out a few minutes later. Never at night, so the test starts at noon. */
    void deliverSoon() {
        while (dispatcher.dispatch() > 0) {
            // Until none is left.
        }
        ((AdjustableClock) clock).set(clock.instant().plus(Duration.ofMinutes(4)));
        while (queue.deliver() > 0) {
            // Until nothing is due.
        }
    }

    LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), ZoneId.of("Europe/Madrid"));
    }

    /** Pablo (secretary) opens a period for those sections until that day. */
    UUID open(String sections, LocalDate deadline) throws Exception {
        UUID id = Ids.newId();
        HttpResponse<String> r = kraal("pablo", "POST", "/v1/kraal/update-periods", period(id, sections, deadline, "Revisad los datos"));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return id;
    }

    static String period(UUID id, String sections, LocalDate deadline, String message) {
        return "{\"id\":\"" + id + "\",\"sectionIds\":" + sections + ",\"deadline\":\"" + deadline + "\",\"message\":\"" + message + "\"}";
    }

    static String confirmation(UUID id, Object... memberAndBlocks) {
        List<String> items = new ArrayList<>();
        for (int i = 0; i < memberAndBlocks.length; i += 2) {
            items.add("{\"memberId\":\"" + memberAndBlocks[i] + "\",\"blocks\":" + memberAndBlocks[i + 1] + "}");
        }
        return "{\"id\":\"" + id + "\",\"confirmations\":[" + String.join(",", items) + "]}";
    }

    HttpResponse<String> confirm(String token, UUID period, String body) throws Exception {
        return app("POST", "/v1/family/update-periods/" + period + "/confirm", token, body);
    }

    void openHealth(String token, UUID member) throws Exception {
        HttpResponse<String> r = app("GET", "/v1/family/children/" + member + "/health", token, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
    }

    /** Sends a health record with nothing special in it; the group has not reviewed it yet. */
    void fillInHealth(String token, UUID member) throws Exception {
        JsonNode d = read(app("GET", "/v1/family/children/" + member + "/health", token, null)).path("declaration");
        String no = "{\"answer\":\"no\"}";
        String none = "{\"answer\":\"no\",\"items\":[]}";
        HttpResponse<String> r = app("POST", "/v1/family/children/" + member + "/health/change-requests", token,
                "{\"id\":\"" + Ids.newId() + "\",\"content\":{\"allergies\":" + none + ",\"medication\":" + none + ",\"diet\":" + no
                        + ",\"conditions\":" + no + ",\"observations\":" + no + ",\"emergencyContacts\":[{\"name\":\"Abuela inventada\","
                        + "\"phone\":\"600000001\",\"relationship\":\"abuela\"}]},\"declaration\":{\"version\":\""
                        + d.path("version").asString() + "\",\"language\":\"" + d.path("language").asString() + "\",\"wording\":\""
                        + d.path("wording").asString() + "\",\"sha256\":\"" + d.path("sha256").asString() + "\"}}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
    }

    JsonNode myPeriod(String token, UUID period) throws Exception {
        HttpResponse<String> r = app("GET", "/v1/family/update-periods", token, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        for (JsonNode p : read(r).path("updatePeriods")) {
            if (p.path("id").asString().equals(period.toString())) {
                return p;
            }
        }
        return null;
    }

    static JsonNode memberIn(JsonNode period, UUID member) {
        for (JsonNode m : period.path("members")) {
            if (m.path("member").path("id").asString().equals(member.toString())) {
                return m;
            }
        }
        return null;
    }

    JsonNode tracking(String key, UUID period) throws Exception {
        HttpResponse<String> r = kraal(key, "GET", "/v1/kraal/update-periods/" + period + "/tracking", null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    static JsonNode tracked(JsonNode list, UUID member) {
        for (JsonNode m : list) {
            if (m.path("member").path("id").asString().equals(member.toString())) {
                return m;
            }
        }
        return null;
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

    // --- «Todo sigue igual» -------------------------------------------------------------------------------------

    @Test
    void everything_stays_the_same_for_two_children_with_the_health_record_opened_is_a_complete_answer() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID second = enroll(f.token(), f.surnames(), ALL_RIGHTS);
        fillInHealth(f.token(), f.member());
        fillInHealth(f.token(), second);
        UUID period = open("[\"" + TROOP + "\"]", today().plusDays(14));
        JsonNode p = myPeriod(f.token(), period);
        assertThat(p.path("message").asString()).isEqualTo("Revisad los datos");
        assertThat(p.path("members")).hasSize(2);
        assertThat(memberIn(p, f.member()).path("canConfirm").asBoolean()).isTrue();
        assertThat(memberIn(p, f.member()).path("healthOpened").asBoolean()).isFalse();
        assertThat(memberIn(p, f.member()).has("confirmation")).isFalse();
        // Nothing of the kraal in the family's view.
        assertThat(p.toString()).doesNotContain("openedBy").doesNotContain("Ruiz").doesNotContain("pending");

        // The health block is not confirmed with a general button: the record has to be opened first.
        UUID id = Ids.newId();
        JsonNode refused = problem(confirm(f.token(), period, confirmation(id, f.member(), UNCHANGED, second, UNCHANGED)),
                409, "health-record-not-opened");
        assertThat(refused.path("memberId").asString()).isIn(f.member().toString(), second.toString());
        // All or nothing: no answer was kept.
        assertThat(memberIn(myPeriod(f.token(), period), f.member()).has("confirmation")).isFalse();

        openHealth(f.token(), f.member());
        openHealth(f.token(), second);
        assertThat(memberIn(myPeriod(f.token(), period), second).path("healthOpened").asBoolean()).isTrue();
        HttpResponse<String> r = confirm(f.token(), period, confirmation(id, f.member(), UNCHANGED, second, UNCHANGED));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        JsonNode done = read(r);
        for (UUID m : List.of(f.member(), second)) {
            JsonNode c = memberIn(done, m).path("confirmation");
            assertThat(c.path("blocks").path("health").asString()).isEqualTo("unchanged");
            assertThat(c.path("confirmedBy").path("isMe").asBoolean()).isTrue();
            assertThat(c.path("confirmedAt").asString()).isNotBlank();
            assertThat(memberIn(done, m).path("canConfirm").asBoolean()).isFalse();
        }
        // A retry with the same id returns the same answer.
        HttpResponse<String> again = confirm(f.token(), period, confirmation(id, f.member(), UNCHANGED, second, UNCHANGED));
        assertThat(again.statusCode()).isEqualTo(200);
        assertThat(as("groups_owner", BREZO, "select count(*) from groups.update_confirmation where period_id = '" + period + "'"))
                .isEqualTo("2");
        // The kraal sees who answered and when; the events carry identifiers only.
        JsonNode t = tracking("pablo", period);
        JsonNode responded = tracked(t.path("responded"), f.member());
        assertThat(responded.path("confirmedBy").path("surnames").asString()).isEqualTo(f.surnames());
        assertThat(responded.path("capacity").asString()).isEqualTo("guardian");
        assertThat(tracked(t.path("pending"), f.member())).isNull();
        String events = events(BREZO, period.toString());
        assertThat(events).contains("groups.update-period-opened.v1").contains("groups.data-confirmed.v1")
                .doesNotContain("Revisad").doesNotContain("unchanged").doesNotContain(f.surnames());
    }

    @Test
    void a_health_record_left_empty_is_kept_as_not_filled_and_not_as_unchanged() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID filled = enroll(f.token(), f.surnames(), ALL_RIGHTS);
        UUID period = open("[]", today().plusDays(14));
        openHealth(f.token(), f.member());
        fillInHealth(f.token(), filled);
        // The rest of the answer is not held back, and the client does not decide it: it says «unchanged».
        UUID id = Ids.newId();
        HttpResponse<String> r = confirm(f.token(), period, confirmation(id, f.member(), UNCHANGED, filled, UNCHANGED));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        JsonNode empty = memberIn(read(r), f.member()).path("confirmation").path("blocks");
        assertThat(empty.path("health").asString()).isEqualTo("not-filled");
        assertThat(empty.path("data").asString()).isEqualTo("unchanged");
        assertThat(memberIn(read(r), filled).path("confirmation").path("blocks").path("health").asString()).isEqualTo("unchanged");
        // Whoever can view health records in the kraal sees it; the secretary, nothing about health.
        assertThat(tracked(tracking("marta", period).path("responded"), f.member()).path("blocks").path("health").asString())
                .isEqualTo("not-filled");
        assertThat(tracking("pablo", period).toString()).doesNotContain("not-filled").doesNotContain("\"health\"");
        assertThat(events(BREZO, period.toString())).doesNotContain("not-filled");
        // A retry answers the same, even if it was filled in afterwards: it is what was answered then.
        fillInHealth(f.token(), f.member());
        HttpResponse<String> again = confirm(f.token(), period, confirmation(id, f.member(), UNCHANGED, filled, UNCHANGED));
        assertThat(memberIn(read(again), f.member()).path("confirmation").path("blocks").path("health").asString())
                .isEqualTo("not-filled");
    }

    @Test
    void the_client_cannot_answer_not_filled_by_itself() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID period = open("[]", today().plusDays(14));
        openHealth(f.token(), f.member());
        JsonNode r = problem(confirm(f.token(), period, confirmation(Ids.newId(), f.member(),
                UNCHANGED.replace("\"health\":\"unchanged\"", "\"health\":\"not-filled\""))), 400, "invalid-request");
        assertThat(r.path("fields").toString()).contains("blocks.health");
    }

    @Test
    void a_health_record_nobody_can_read_any_more_counts_as_not_filled() throws Exception {
        Family f = family(ALL_RIGHTS);
        fillInHealth(f.token(), f.member());
        // It is moved to a round of its own, so that destroying that key touches nothing else in the shared database.
        UUID round = Ids.newId();
        as("groups_owner", BREZO, "insert into groups.round (id, tenant_id, name, valid_from, valid_to, status) values ('" + round
                + "', '" + BREZO + "', 'Ronda destruida (revisión)', '2018-09-01', '2019-07-31', 'closed')");
        byte[][] sealed = {null};
        CurrentContext.with(Context.system(BREZO), () -> {
            sealed[0] = encryption.encrypt(round, "{}", new FieldEncryption.Location("health_change_request", "content", round));
            encryption.destroyKey(round);
        });
        assertThat(as("groups_owner", BREZO, "update groups.health_change_request set content = decode('"
                + HexFormat.of().formatHex(sealed[0]) + "', 'hex') where member_id = '" + f.member() + "'")).isEqualTo("1");
        UUID period = open("[]", today().plusDays(14));
        openHealth(f.token(), f.member());
        HttpResponse<String> r = confirm(f.token(), period, confirmation(Ids.newId(), f.member(), UNCHANGED));
        assertThat(memberIn(read(r), f.member()).path("confirmation").path("blocks").path("health").asString()).isEqualTo("not-filled");
    }

    @Test
    void with_changes_each_block_says_so_and_the_changes_go_their_own_way() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID period = open("[]", today().plusDays(7));
        // The family asks for a data change through package 08's first part, then answers the review.
        HttpResponse<String> change = app("POST", "/v1/family/children/" + f.member() + "/data-change-requests", f.token(),
                "{\"id\":\"" + Ids.newId() + "\",\"fields\":[\"phone\"],\"before\":{},\"value\":{\"phone\":\"600 300 300\"}}");
        assertThat(change.statusCode()).as(change.body()).isEqualTo(200);
        String blocks = "{\"data\":\"changed\",\"guardians\":\"unchanged\",\"documents\":\"unchanged\",\"health\":\"changed\"}";
        HttpResponse<String> r = confirm(f.token(), period, confirmation(Ids.newId(), f.member(), blocks));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(memberIn(read(r), f.member()).path("confirmation").path("blocks").path("data").asString()).isEqualTo("changed");
        // The group coordination sees the health block; the secretary does not (not health data, but about it).
        JsonNode marta = tracked(tracking("marta", period).path("responded"), f.member());
        assertThat(marta.path("blocks").path("health").asString()).isEqualTo("changed");
        JsonNode pablo = tracked(tracking("pablo", period).path("responded"), f.member());
        assertThat(pablo.path("blocks").path("data").asString()).isEqualTo("changed");
        assertThat(pablo.path("blocks").has("health")).isFalse();
    }

    @Test
    void an_invalid_answer_names_the_wrong_blocks() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID period = open("[]", today().plusDays(7));
        JsonNode r = problem(confirm(f.token(), period, confirmation(Ids.newId(), f.member(),
                "{\"data\":\"maybe\",\"guardians\":\"unchanged\",\"documents\":\"unchanged\"}")), 400, "invalid-request");
        assertThat(r.path("fields").toString()).contains("blocks.data").contains("blocks.health");
        problem(confirm(f.token(), period, "{\"id\":\"" + Ids.newId() + "\",\"confirmations\":[]}"), 400, "invalid-request");
        problem(confirm(f.token(), period, confirmation(Ids.newId(), f.member(), UNCHANGED, f.member(), UNCHANGED)),
                400, "invalid-request");
        problem(confirm(f.token(), period, "{\"confirmations\":[]}"), 400, "invalid-request");
    }

    // --- Who is asked ---------------------------------------------------------------------------------------------

    @Test
    void a_family_that_joins_during_the_period_is_asked_too_and_other_sections_are_not() throws Exception {
        UUID troop = open("[\"" + TROOP + "\"]", today().plusDays(10));
        UUID cubs = open("[\"" + CUBS + "\"]", today().plusDays(10));
        int before = read(kraal("pablo", "GET", "/v1/kraal/update-periods", null)).path("updatePeriods").size();
        assertThat(before).isGreaterThanOrEqualTo(2);
        Family f = family(ALL_RIGHTS);
        assertThat(myPeriod(f.token(), troop)).isNotNull();
        assertThat(memberIn(myPeriod(f.token(), troop), f.member())).isNotNull();
        assertThat(myPeriod(f.token(), cubs)).isNull();
        assertThat(tracked(tracking("pablo", troop).path("pending"), f.member())).isNotNull();
        assertThat(tracked(tracking("pablo", cubs).path("pending"), f.member())).isNull();
        // The confirmation of a member outside the period's sections: the period does not exist for them.
        problem(confirm(f.token(), cubs, confirmation(Ids.newId(), f.member(), UNCHANGED)), 404, "not-found");
    }

    @Test
    void with_two_guardians_one_answers_and_the_other_sees_who_did_it() throws Exception {
        UUID period = open("[\"" + CUBS + "\"]", today().plusDays(10));
        String javier = familySession("javier", BREZO);
        String ana = familySession("ana", BREZO);
        openHealth(javier, MARIO);
        assertThat(confirm(javier, period, confirmation(Ids.newId(), MARIO, UNCHANGED)).statusCode()).isEqualTo(200);
        JsonNode seen = memberIn(myPeriod(ana, period), MARIO);
        assertThat(seen.path("confirmation").path("confirmedBy").path("name").asString()).isEqualTo("Javier");
        assertThat(seen.path("confirmation").path("confirmedBy").path("isMe").asBoolean()).isFalse();
        assertThat(seen.path("canConfirm").asBoolean()).isFalse();
        // Ana answers too: the first answer counts and she is told.
        openHealth(ana, MARIO);
        JsonNode r = problem(confirm(ana, period, confirmation(Ids.newId(), MARIO, UNCHANGED)), 409, "update-already-confirmed");
        assertThat(r.path("memberId").asString()).isEqualTo(MARIO.toString());
        // The seeded period: Javier said everything stays the same for Mario, Hugo is pending.
        JsonNode seeded = memberIn(myPeriod(ana, SEEDED_BREZO), MARIO);
        assertThat(seeded.path("confirmation").path("confirmedBy").path("name").asString()).isEqualTo("Javier");
        assertThat(tracked(tracking("marta", SEEDED_BREZO).path("pending"), HUGO).path("lastRemindedAt").asString()).isNotBlank();
    }

    @Test
    void of_two_guardians_answering_at_once_only_the_first_counts() throws Exception {
        UUID period = open("[\"" + TROOP + "\"]", today().plusDays(10));
        String javier = familySession("javier", BREZO);
        String ana = familySession("ana", BREZO);
        openHealth(javier, LUCIA);
        openHealth(ana, LUCIA);
        List<CompletableFuture<HttpResponse<String>>> all = new ArrayList<>();
        for (String token : List.of(ana, javier, ana, javier)) {
            all.add(CompletableFuture.supplyAsync(() -> {
                try {
                    return confirm(token, period, confirmation(Ids.newId(), LUCIA, UNCHANGED));
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }));
        }
        List<Integer> codes = all.stream().map(CompletableFuture::join).map(HttpResponse::statusCode).toList();
        assertThat(codes).containsOnlyOnce(200).contains(409).doesNotContain(500);
        assertThat(as("groups_owner", BREZO, "select count(*) from groups.update_confirmation where period_id = '" + period + "'"))
                .isEqualTo("1");
    }

    @Test
    void the_adult_holder_answers_about_themselves() throws Exception {
        UUID period = open("[\"" + ROVERS + "\"]", today().plusDays(10));
        String sofia = familySession("sofia", BREZO);
        JsonNode mine = memberIn(myPeriod(sofia, period), SOFIA);
        assertThat(mine.path("isMe").asBoolean()).isTrue();
        problem(confirm(sofia, period, confirmation(Ids.newId(), SOFIA, UNCHANGED)), 409, "health-record-not-opened");
        assertThat(app("GET", "/v1/family/me/health", sofia, null).statusCode()).isEqualTo(200);
        HttpResponse<String> r = confirm(sofia, period, confirmation(Ids.newId(), SOFIA, UNCHANGED));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(tracked(tracking("pablo", period).path("responded"), SOFIA).path("capacity").asString()).isEqualTo("holder");
    }

    // --- Deadline, closing and reminders --------------------------------------------------------------------------

    @Test
    void a_period_past_its_deadline_or_closed_takes_no_answers_and_keeps_those_given() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID other = open("[]", today().plusDays(5));
        openHealth(f.token(), f.member());
        UUID id = Ids.newId();
        assertThat(confirm(f.token(), other, confirmation(id, f.member(), UNCHANGED)).statusCode()).isEqualTo(200);
        HttpResponse<String> closed = kraal("marta", "POST", "/v1/kraal/update-periods/" + other + "/close", null);
        assertThat(closed.statusCode()).as(closed.body()).isEqualTo(200);
        assertThat(read(closed).path("open").asBoolean()).isFalse();
        assertThat(read(closed).path("responded").asInt()).isGreaterThanOrEqualTo(1);
        assertThat(read(kraal("marta", "POST", "/v1/kraal/update-periods/" + other + "/close", null)).path("closedAt").asString())
                .isEqualTo(read(closed).path("closedAt").asString());
        // The retry of an answer given in time is still the same answer; a new one is refused.
        assertThat(confirm(f.token(), other, confirmation(id, f.member(), UNCHANGED)).statusCode()).isEqualTo(200);
        Family late = family(ALL_RIGHTS);
        openHealth(late.token(), late.member());
        problem(confirm(late.token(), other, confirmation(Ids.newId(), late.member(), UNCHANGED)), 409, "update-period-closed");
        assertThat(myPeriod(late.token(), other)).isNull();

        // Past its deadline (the last day is included).
        UUID period = open("[]", today());
        ((AdjustableClock) clock).set(clock.instant().plus(Duration.ofDays(2)));
        Family after = family(ALL_RIGHTS);
        openHealth(after.token(), after.member());
        assertThat(myPeriod(after.token(), period)).isNull();
        problem(confirm(after.token(), period, confirmation(Ids.newId(), after.member(), UNCHANGED)), 409, "update-period-closed");
        problem(kraal("pablo", "POST", "/v1/kraal/update-periods/" + period + "/remind", "{}"), 409, "update-period-closed");
        assertThat(read(kraal("pablo", "GET", "/v1/kraal/update-periods/" + period + "/tracking", null))
                .path("updatePeriod").path("open").asBoolean()).isFalse();
    }

    @Test
    void reminders_reach_the_pending_families_at_most_once_a_day_and_without_names() throws Exception {
        // From the start and never back: the outbox does not see an event of later. At noon there are no quiet hours.
        ((AdjustableClock) clock).set(today().atTime(12, 0).atZone(ZoneId.of("Europe/Madrid")).toInstant());
        Family pending = family(ALL_RIGHTS);
        Family answered = family(ALL_RIGHTS);
        Family quiet = family("[\"view\",\"documents\"]");
        UUID period = open("[\"" + TROOP + "\"]", today().plusDays(10));
        openHealth(answered.token(), answered.member());
        assertThat(confirm(answered.token(), period, confirmation(Ids.newId(), answered.member(), UNCHANGED)).statusCode())
                .isEqualTo(200);
        JsonNode before = tracking("pablo", period);
        assertThat(before.path("remindableFamilies").asInt()).isPositive();
        HttpResponse<String> r = kraal("pablo", "POST", "/v1/kraal/update-periods/" + period + "/remind",
                "{\"memberIds\":[\"" + pending.member() + "\",\"" + answered.member() + "\",\"" + quiet.member() + "\"]}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(read(r).path("reminded").asInt()).isEqualTo(1);
        deliverSoon();
        List<EmailChannel.Email> sent = reminders(pending.email());
        assertThat(sent).hasSize(1);
        assertThat(sent.get(0).subject() + sent.get(0).text()).contains("mikraal").doesNotContain(pending.surnames())
                .doesNotContain("Nora").doesNotContain("Revisad los datos");
        // Neither who answered nor who has no notices right gets one.
        assertThat(reminders(answered.email())).isEmpty();
        assertThat(reminders(quiet.email())).isEmpty();
        // Same day: no second email.
        JsonNode again = read(kraal("marta", "POST", "/v1/kraal/update-periods/" + period + "/remind",
                "{\"memberIds\":[\"" + pending.member() + "\"]}"));
        assertThat(again.path("reminded").asInt()).isZero();
        assertThat(again.path("alreadyRemindedToday").asInt()).isEqualTo(1);
        deliverSoon();
        assertThat(reminders(pending.email())).hasSize(1);
        assertThat(tracked(tracking("pablo", period).path("pending"), pending.member()).path("lastRemindedAt").asString())
                .isNotBlank();
        // Not answering blocks nothing: the family still asks for a data change.
        assertThat(app("POST", "/v1/family/children/" + pending.member() + "/data-change-requests", pending.token(),
                "{\"id\":\"" + Ids.newId() + "\",\"fields\":[\"phone\"],\"before\":{},\"value\":{\"phone\":\"600 200 200\"}}")
                .statusCode()).isEqualTo(200);
        // A member outside the period cannot be named.
        problem(kraal("pablo", "POST", "/v1/kraal/update-periods/" + period + "/remind", "{\"memberIds\":[\"" + MARIO + "\"]}"),
                400, "invalid-request");
        // The next day, another.
        ((AdjustableClock) clock).set(clock.instant().plus(Duration.ofDays(1)));
        assertThat(read(kraal("pablo", "POST", "/v1/kraal/update-periods/" + period + "/remind",
                "{\"memberIds\":[\"" + pending.member() + "\"]}")).path("reminded").asInt()).isEqualTo(1);
        deliverSoon();
        assertThat(reminders(pending.email())).hasSize(2);
    }

    @Test
    void opening_a_period_checks_its_fields_and_is_idempotent() throws Exception {
        UUID id = Ids.newId();
        JsonNode bad = problem(kraal("pablo", "POST", "/v1/kraal/update-periods",
                period(id, "[\"" + Ids.newId() + "\"]", today().minusDays(1), " ")), 400, "invalid-request");
        assertThat(bad.path("fields").toString()).contains("deadline").contains("message").contains("sectionIds");
        problem(kraal("pablo", "POST", "/v1/kraal/update-periods", period(id, "[]", today().plusYears(2), "x")), 400, "invalid-request");
        problem(kraal("pablo", "POST", "/v1/kraal/update-periods",
                period(id, "[\"" + SeedData.section("drago", "troop") + "\"]", today().plusDays(3), "x")), 400, "invalid-request");
        HttpResponse<String> first = kraal("pablo", "POST", "/v1/kraal/update-periods",
                period(id, "[\"" + TROOP + "\",\"" + CUBS + "\"]", today().plusDays(3), "Antes del campamento"));
        assertThat(first.statusCode()).as(first.body()).isEqualTo(200);
        JsonNode p = read(first);
        assertThat(p.path("sections")).hasSize(2);
        assertThat(p.path("open").asBoolean()).isTrue();
        assertThat(p.path("openedBy").path("name").asString()).isEqualTo("Pablo");
        HttpResponse<String> again = kraal("marta", "POST", "/v1/kraal/update-periods",
                period(id, "[]", today().plusDays(9), "Otro"));
        assertThat(read(again).path("message").asString()).isEqualTo("Antes del campamento");
        assertThat(as("groups_owner", BREZO, "select count(*) from groups.outbox where type = 'groups.update-period-opened.v1'"
                + " and envelope::text like '%" + id + "%'")).isEqualTo("1");
    }

    // --- Permissions ------------------------------------------------------------------------------------------

    @Test
    void only_the_secretary_and_the_group_coordination_manage_update_periods() throws Exception {
        UUID period = open("[]", today().plusDays(5));
        for (String key : List.of("irene", "raul", "elena")) {
            problem(kraal(key, "POST", "/v1/kraal/update-periods", period(Ids.newId(), "[]", today().plusDays(5), "x")), 403, "forbidden");
            problem(kraal(key, "GET", "/v1/kraal/update-periods", null), 403, "forbidden");
            problem(kraal(key, "GET", "/v1/kraal/update-periods/" + period + "/tracking", null), 403, "forbidden");
            problem(kraal(key, "POST", "/v1/kraal/update-periods/" + period + "/remind", "{}"), 403, "forbidden");
            problem(kraal(key, "POST", "/v1/kraal/update-periods/" + period + "/close", null), 403, "forbidden");
        }
        String ana = familySession("ana", BREZO);
        assertThat(submit("GET", "/v1/kraal/update-periods", ana, null).statusCode()).isEqualTo(403);
        assertThat(kraal("marta", "GET", "/v1/kraal/update-periods/" + period + "/tracking", null).statusCode()).isEqualTo(200);
        assertThat(kraal("pablo", "GET", "/v1/kraal/update-periods", null).statusCode()).isEqualTo(200);
    }

    @Test
    void a_guardian_needs_the_documents_right_and_the_right_to_view_to_answer() throws Exception {
        UUID period = open("[]", today().plusDays(5));
        Family noDocuments = family("[\"view\",\"notices\"]");
        assertThat(memberIn(myPeriod(noDocuments.token(), period), noDocuments.member()).path("canConfirm").asBoolean()).isFalse();
        JsonNode r = problem(confirm(noDocuments.token(), period, confirmation(Ids.newId(), noDocuments.member(), UNCHANGED)),
                403, "missing-right");
        assertThat(r.path("right").asString()).isEqualTo("documents");
        Family noView = family("[\"documents\"]");
        assertThat(memberIn(myPeriod(noView.token(), period), noView.member()).path("canConfirm").asBoolean()).isFalse();
        r = problem(confirm(noView.token(), period, confirmation(Ids.newId(), noView.member(), UNCHANGED)), 403, "missing-right");
        assertThat(r.path("right").asString()).isEqualTo("view");
        // Someone else's child does not exist for them.
        problem(confirm(noView.token(), period, confirmation(Ids.newId(), LUCIA, UNCHANGED)), 404, "not-found");
        problem(confirm(noView.token(), Ids.newId(), confirmation(Ids.newId(), noView.member(), UNCHANGED)), 404, "not-found");
    }

    // --- Isolation, seed and sessions -------------------------------------------------------------------------

    @Test
    void another_group_never_sees_or_touches_an_update_period() throws Exception {
        UUID period = open("[]", today().plusDays(5));
        String tomas = session("tomas", DRAGO);
        problem(get("/v1/kraal/update-periods/" + period + "/tracking", tomas), 404, "not-found");
        problem(submit("POST", "/v1/kraal/update-periods/" + period + "/remind", tomas, "{}"), 404, "not-found");
        problem(submit("POST", "/v1/kraal/update-periods/" + period + "/close", tomas, null), 404, "not-found");
        assertThat(get("/v1/kraal/update-periods", tomas).body()).doesNotContain(period.toString()).contains(SEEDED_DRAGO.toString());
        // Reusing another group's id to open one is refused, and Brezo's stays as it was.
        problem(submit("POST", "/v1/kraal/update-periods", tomas, period(period, "[]", today().plusDays(5), "x")), 400,
                "invalid-request");
        String ivan = familySession("ivan", DRAGO);
        assertThat(app("GET", "/v1/family/update-periods", ivan, null).body()).doesNotContain(period.toString())
                .contains(SEEDED_DRAGO.toString());
        problem(confirm(ivan, period, confirmation(Ids.newId(), NOA, UNCHANGED)), 404, "not-found");
        // Ana (Brezo) on Drago's period, and on Noa.
        String ana = familySession("ana", BREZO);
        problem(confirm(ana, SEEDED_DRAGO, confirmation(Ids.newId(), LUCIA, UNCHANGED)), 404, "not-found");
        assertThat(app("GET", "/v1/family/update-periods", ana, null).body()).doesNotContain(SEEDED_DRAGO.toString());
        for (String table : List.of("update_period", "update_confirmation", "update_reminder")) {
            String column = table.equals("update_period") ? "id" : "period_id";
            assertThat(as("groups_app", DRAGO, "select count(*) from groups." + table + " where " + column + " = '" + SEEDED_BREZO + "'"))
                    .isEqualTo("0");
            assertThat(as("groups_app", BREZO, "select count(*) from groups." + table + " where " + column + " = '" + SEEDED_DRAGO + "'"))
                    .isEqualTo("0");
            assertThat(as("groups_app", DRAGO, "select count(*) from groups." + table + " where " + column + " = '" + SEEDED_DRAGO + "'"))
                    .isEqualTo("1");
        }
        // A reminder from Brezo never reaches Drago's families.
        int before = reminders("ivan.hernandez@example.com").size();
        kraal("pablo", "POST", "/v1/kraal/update-periods/" + period + "/remind", "{}");
        deliverSoon();
        assertThat(reminders("ivan.hernandez@example.com")).hasSize(before);
    }

    @Test
    void without_a_session_nothing_is_served() throws Exception {
        UUID x = Ids.newId();
        for (String[] op : new String[][] {
                {"GET", "/v1/family/update-periods"},
                {"POST", "/v1/family/update-periods/" + x + "/confirm"},
                {"GET", "/v1/kraal/update-periods"},
                {"POST", "/v1/kraal/update-periods"},
                {"GET", "/v1/kraal/update-periods/" + x + "/tracking"},
                {"POST", "/v1/kraal/update-periods/" + x + "/remind"},
                {"POST", "/v1/kraal/update-periods/" + x + "/close"}}) {
            HttpResponse<String> r = app(op[0], op[1], null, op[0].equals("GET") ? null : "{}");
            assertThat(r.statusCode()).as(op[0] + " " + op[1]).isEqualTo(401);
        }
    }
}
