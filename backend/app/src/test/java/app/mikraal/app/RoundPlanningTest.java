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
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 10, first part: planning the next round and opening its renewal. Every test plans its own rounds in Brezo
 * after the seeded 2027–28 (2028–29, 2029–30, 2030–31) and forgets them at the end, so the seeded planned rounds stay
 * as they are; the seed is used where it is the point (Drago's open renewal, Hugo and Noa marked to stay). Made-up
 * data only.
 */
class RoundPlanningTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final ZoneId MADRID = ZoneId.of("Europe/Madrid");
    static final UUID BREZO = SeedData.group("brezo");
    static final UUID DRAGO = SeedData.group("drago");
    static final UUID LUCIA = SeedData.person("brezo", "lucia");
    static final UUID MARIO = SeedData.person("brezo", "mario");
    static final UUID SOFIA = SeedData.person("brezo", "sofia");
    static final UUID DANIEL = SeedData.person("brezo", "daniel");
    static final UUID HUGO = SeedData.person("brezo", "hugo");
    static final UUID ANA = SeedData.person("brezo", "ana");
    static final UUID NOA = SeedData.person("drago", "noa");
    static final UUID CUBS = SeedData.section("brezo", "cubs");
    static final UUID TROOP = SeedData.section("brezo", "troop");
    static final UUID VENTURES = SeedData.section("brezo", "ventures");
    static final UUID ROVERS = SeedData.section("brezo", "rovers");
    static final UUID OPEN_BREZO = UUID.fromString("019af232-b208-7a7d-85d7-b6852a69a0c3");
    static final UUID PLANNED_BREZO = UUID.fromString("019af232-b2c1-7a71-8c61-1a2b3c4d5e91");
    static final UUID PLANNED_DRAGO = UUID.fromString("019af232-b2c2-7b72-8d62-2b3c4d5e6fa2");
    static final String ALL_RIGHTS = "[\"view\",\"documents\",\"sign\",\"pay\",\"notices\",\"pickup\"]";

    @Autowired
    Clock clock;

    @AfterEach
    void resetClock() {
        ((AdjustableClock) clock).reset();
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

    HttpResponse<String> kraal(String key, String method, String path, String json) throws Exception {
        return submit(method, path, session(key, BREZO), json);
    }

    HttpResponse<String> marta(String method, String path, String json) throws Exception {
        return kraal("marta", method, path, json);
    }

    String round(UUID id, String name, int startYear, String sections) {
        return "{\"id\":\"" + id + "\"," + fields(name, startYear, today().plusDays(10), sections) + "}";
    }

    static String fields(String name, int startYear, LocalDate deadline, String sections) {
        return "\"name\":\"" + name + "\",\"validFrom\":\"" + startYear + "-09-01\",\"validTo\":\"" + (startYear + 1)
                + "-08-31\",\"renewalDeadline\":\"" + deadline + "\"" + (sections == null ? "" : ",\"sections\":" + sections);
    }

    /** Marta plans a round from September of that year, with those caps (null for the sections' own). */
    UUID plan(int startYear, String sections) throws Exception {
        UUID id = Ids.newId();
        HttpResponse<String> r = marta("POST", "/v1/kraal/rounds", round(id, startYear + "–" + (startYear + 1 - 2000), startYear,
                sections));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(read(r).path("status").asString()).isEqualTo("planned");
        return id;
    }

    JsonNode view(UUID round) throws Exception {
        HttpResponse<String> r = marta("GET", "/v1/kraal/rounds/" + round, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    /** Removes a round planned by a test, with what hangs from it (the application role cannot delete). */
    void forget(UUID... rounds) throws Exception {
        for (UUID round : rounds) {
            asOwner("select set_config('app.erasing', 'on', false); delete from groups.round_stay where round_id = '" + round + "'");
            asOwner("delete from groups.round_section where round_id = '" + round + "'");
            asOwner("delete from groups.round where id = '" + round + "'");
        }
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

    String openedEvents(UUID round) throws Exception {
        return asOwner("select count(*) from groups.outbox where type = 'groups.round-opened.v1' and envelope::text like '%"
                + round + "%'");
    }

    static JsonNode member(JsonNode round, UUID id) {
        for (JsonNode m : round.path("preview").path("members")) {
            if (m.path("id").asString().equals(id.toString())) {
                return m;
            }
        }
        throw new AssertionError("Not in the preview: " + id);
    }

    static JsonNode section(JsonNode round, UUID id) {
        for (JsonNode s : round.path("preview").path("sections")) {
            if (s.path("section").path("id").asString().equals(id.toString())) {
                return s;
            }
        }
        throw new AssertionError("No section " + id);
    }

    static JsonNode capacity(JsonNode round, UUID id) {
        for (JsonNode s : round.path("capacities")) {
            if (s.path("section").path("id").asString().equals(id.toString())) {
                return s;
            }
        }
        throw new AssertionError("No section " + id);
    }

    static String to(JsonNode member) {
        return member.path("to").path("type").asString(null);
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

    /** A new account applies for two children in Brezo's troop and Irene admits them: two members, one family. */
    List<UUID> familyOfTwo() throws Exception {
        String subject = UUID.randomUUID().toString();
        String token = Tokens.with(subject, sid(), Map.of("email", "round-" + subject.substring(0, 8) + "@example.com",
                "email_verified", true));
        HttpResponse<String> created = submit("POST", "/v1/accounts", token,
                "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}");
        assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
        String surnames = "Ronda " + subject.substring(0, 6);
        List<UUID> r = new ArrayList<>();
        for (String name : List.of("Nora", "Leo")) {
            UUID id = Ids.newId();
            String draft = "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO + "\",\"forWhom\":\"child\",\"member\":{\"name\":\""
                    + name + "\",\"surnames\":\"" + surnames + "\",\"birthDate\":\"2013-04-04\"},\"guardians\":[{\"name\":\"Padre\","
                    + "\"surnames\":\"" + surnames + "\",\"relationship\":\"father\",\"isMe\":true}],\"emergencyContact\":"
                    + "{\"name\":\"Tía\",\"phone\":\"+34 600 000 000\"}}";
            assertThat(app("POST", "/v1/family/enrollments", token, draft).statusCode()).isEqualTo(200);
            assertThat(app("POST", "/v1/family/enrollments/" + id + "/submit", token, null).statusCode()).isEqualTo(200);
            HttpResponse<String> admitted = submit("POST", "/v1/kraal/enrollments/" + id + "/admit", session("irene", BREZO),
                    "{\"rights\":[{\"index\":0,\"rights\":" + ALL_RIGHTS + "}]}");
            assertThat(admitted.statusCode()).as(admitted.body()).isEqualTo(200);
            r.add(UUID.fromString(read(admitted).path("memberId").asString()));
        }
        return r;
    }

    // --- Planning ---------------------------------------------------------------------------------------------

    @Test
    void planning_a_round_checks_its_fields_and_is_idempotent() throws Exception {
        // Wrong fields, all at once and without values.
        JsonNode bad = problem(marta("POST", "/v1/kraal/rounds", "{\"id\":\"" + Ids.newId() + "\",\"name\":\" \",\"validFrom\":"
                + "\"2028-09-01\",\"validTo\":\"2028-08-31\",\"renewalDeadline\":\"" + today().minusDays(1) + "\",\"sections\":"
                + "[{\"sectionId\":\"" + Ids.newId() + "\",\"capacity\":3}]}"), 400, "invalid-request");
        assertThat(bad.path("fields").toString()).contains("name", "validTo", "renewalDeadline", "sections");
        problem(marta("POST", "/v1/kraal/rounds", "{\"id\":\"" + Ids.newId() + "\"," + fields("Larga", 2028, today().plusDays(1),
                "[{\"sectionId\":\"" + TROOP + "\",\"capacity\":1000}]") + "}"), 400, "invalid-request");
        // It overlaps the seeded 2027–28, and a round before the open one is not a next round.
        JsonNode overlap = problem(marta("POST", "/v1/kraal/rounds", "{\"id\":\"" + Ids.newId() + "\",\"name\":\"Solapa\","
                + "\"validFrom\":\"2028-03-01\",\"validTo\":\"2029-02-28\",\"renewalDeadline\":\"" + today().plusDays(1) + "\"}"),
                409, "round-overlaps");
        assertThat(overlap.path("roundId").asString()).isEqualTo(PLANNED_BREZO.toString());
        // (its renewal deadline cannot be from today on, either)
        problem(marta("POST", "/v1/kraal/rounds", round(Ids.newId(), "Pasada", 2024, null)), 400, "invalid-request");

        UUID id = Ids.newId();
        UUID second = null;
        try {
            HttpResponse<String> created = marta("POST", "/v1/kraal/rounds", round(id, "2028–29", 2028,
                    "[{\"sectionId\":\"" + TROOP + "\",\"capacity\":5},{\"sectionId\":\"" + CUBS + "\",\"capacity\":null}]"));
            assertThat(created.statusCode()).as(created.body()).isEqualTo(200);
            JsonNode r = read(created);
            assertThat(r.path("status").asString()).isEqualTo("planned");
            assertThat(r.path("renewalOpenedAt").isMissingNode()).isTrue();
            assertThat(capacity(r, TROOP).path("capacity").asInt()).isEqualTo(5);
            assertThat(capacity(r, CUBS).path("capacity").isMissingNode()).isTrue();
            assertThat(r.path("capacities")).hasSize(6);
            assertThat(r.path("preview").path("members").size()).isGreaterThanOrEqualTo(5);
            // A retry, even with another body, returns the same; several at once leave one row.
            assertThat(read(marta("POST", "/v1/kraal/rounds", round(id, "Otra", 2028, null))).path("name").asString())
                    .isEqualTo("2028–29");
            String body = round(id, "2028–29", 2028, null);
            String token = session("marta", BREZO);
            List<CompletableFuture<HttpResponse<String>>> retries = new ArrayList<>();
            for (int i = 0; i < 5; i++) {
                retries.add(CompletableFuture.supplyAsync(() -> {
                    try {
                        return submit("POST", "/v1/kraal/rounds", token, body);
                    } catch (Exception e) {
                        throw new IllegalStateException(e);
                    }
                }));
            }
            for (CompletableFuture<HttpResponse<String>> f : retries) {
                assertThat(f.join().statusCode()).isEqualTo(200);
            }
            assertThat(asOwner("select count(*) from groups.round where id = '" + id + "'")).isEqualTo("1");
            assertThat(asOwner("select count(*) from groups.round_section where round_id = '" + id + "'")).isEqualTo("6");
            // Another group cannot take the id.
            problem(submit("POST", "/v1/kraal/rounds", session("tomas", DRAGO), round(id, "Drago", 2030, null)), 400,
                    "invalid-request");

            // Changing it: name and a cap; the others keep theirs. Overlapping dates are refused.
            HttpResponse<String> changed = marta("PUT", "/v1/kraal/rounds/" + id, "{\"version\":1," + fields("Ronda 2028–29", 2028,
                    today().plusDays(20), "[{\"sectionId\":\"" + VENTURES + "\",\"capacity\":7}]") + "}");
            assertThat(changed.statusCode()).as(changed.body()).isEqualTo(200);
            assertThat(read(changed).path("name").asString()).isEqualTo("Ronda 2028–29");
            assertThat(capacity(read(changed), VENTURES).path("capacity").asInt()).isEqualTo(7);
            assertThat(capacity(read(changed), TROOP).path("capacity").asInt()).isEqualTo(5);
            problem(marta("PUT", "/v1/kraal/rounds/" + id, "{\"version\":2," + fields("Solapa", 2027, today().plusDays(20), null) + "}"),
                    409, "round-overlaps");
            problem(marta("PUT", "/v1/kraal/rounds/" + id, "{\"version\":2,\"name\":\"x\"}"), 400, "invalid-request");
            JsonNode without = problem(marta("PUT", "/v1/kraal/rounds/" + id, "{" + fields("x", 2028, today().plusDays(20), null) + "}"),
                    400, "invalid-request");
            assertThat(without.path("fields").toString()).contains("version");

            // Cancelled, it is still listed, does not count for overlaps and cannot be changed.
            JsonNode cancelled = read(marta("POST", "/v1/kraal/rounds/" + id + "/cancel", null));
            assertThat(cancelled.path("status").asString()).isEqualTo("cancelled");
            assertThat(cancelled.path("preview").isMissingNode()).isTrue();
            assertThat(read(marta("POST", "/v1/kraal/rounds/" + id + "/cancel", null)).path("status").asString())
                    .isEqualTo("cancelled");
            problem(marta("PUT", "/v1/kraal/rounds/" + id, "{\"version\":1," + fields("x", 2028, today().plusDays(20), null) + "}"), 409,
                    "round-not-planned");
            problem(marta("POST", "/v1/kraal/rounds/" + id + "/open-renewal", "{}"), 409, "round-not-planned");
            second = plan(2028, null);
            assertThat(marta("GET", "/v1/kraal/rounds", null).body()).contains(id.toString(), second.toString());
            // The open round cannot be cancelled or changed here.
            problem(marta("POST", "/v1/kraal/rounds/" + OPEN_BREZO + "/cancel", null), 409, "round-not-planned");
            problem(marta("PUT", "/v1/kraal/rounds/" + OPEN_BREZO, "{\"version\":1," + fields("x", 2026, today().plusDays(1), null) + "}"),
                    409, "round-not-planned");
            problem(marta("GET", "/v1/kraal/rounds/" + Ids.newId(), null), 404, "not-found");
        } finally {
            forget(id);
            if (second != null) {
                forget(second);
            }
        }
    }

    // --- The section of the new round -------------------------------------------------------------------------

    @Test
    void born_in_2017_stays_in_the_cubs_until_2028_29_and_goes_to_the_troop_in_2029_30() throws Exception {
        // Mario, born in 2017, is in the cubs in 2026–27.
        JsonNode seeded = view(PLANNED_BREZO);
        assertThat(member(seeded, MARIO).path("roundAge").asInt()).isEqualTo(10);
        assertThat(member(seeded, MARIO).path("from").path("type").asString()).isEqualTo("cubs");
        assertThat(to(member(seeded, MARIO))).isEqualTo("cubs");
        assertThat(member(seeded, HUGO).path("stays").asBoolean()).isTrue();

        UUID next = plan(2028, null);
        try {
            JsonNode r = view(next);
            assertThat(member(r, MARIO).path("roundAge").asInt()).isEqualTo(11);
            assertThat(to(member(r, MARIO))).isEqualTo("cubs");
            assertThat(member(r, MARIO).path("outcome").asString()).isEqualTo("renews");
            // Hugo (2016) goes to the troop; Lucía (2014) stays in it.
            assertThat(to(member(r, HUGO))).isEqualTo("troop");
            assertThat(member(r, HUGO).path("stays").asBoolean()).isFalse();
            assertThat(to(member(r, LUCIA))).isEqualTo("troop");
        } finally {
            forget(next);
        }
        UUID later = plan(2029, null);
        try {
            JsonNode r = view(later);
            assertThat(member(r, MARIO).path("roundAge").asInt()).isEqualTo(12);
            assertThat(to(member(r, MARIO))).isEqualTo("troop");
            assertThat(to(member(r, LUCIA))).isEqualTo("ventures");
        } finally {
            forget(later);
        }
    }

    @Test
    void the_coordination_marks_who_stays_in_their_section() throws Exception {
        UUID id = plan(2028, null);
        try {
            JsonNode before = view(id);
            int cubs = section(before, CUBS).path("expected").asInt();
            int troop = section(before, TROOP).path("expected").asInt();
            int stayingCubs = section(before, CUBS).path("staying").asInt();

            HttpResponse<String> marked = marta("PUT", "/v1/kraal/rounds/" + id + "/members/" + HUGO + "/stay", "{\"stays\":true}");
            assertThat(marked.statusCode()).as(marked.body()).isEqualTo(200);
            JsonNode r = read(marked);
            assertThat(member(r, HUGO).path("stays").asBoolean()).isTrue();
            assertThat(to(member(r, HUGO))).isEqualTo("cubs");
            assertThat(section(r, CUBS).path("expected").asInt()).isEqualTo(cubs + 1);
            assertThat(section(r, CUBS).path("staying").asInt()).isEqualTo(stayingCubs + 1);
            assertThat(section(r, TROOP).path("expected").asInt()).isEqualTo(troop - 1);
            // Marking it again changes nothing; who and when are kept.
            marta("PUT", "/v1/kraal/rounds/" + id + "/members/" + HUGO + "/stay", "{\"stays\":true}");
            assertThat(asOwner("select version || ' ' || (set_by = '" + SeedData.accountId("marta") + "') from groups.round_stay"
                    + " where round_id = '" + id + "' and member_id = '" + HUGO + "'")).isEqualTo("1 true");
            JsonNode unmarked = read(marta("PUT", "/v1/kraal/rounds/" + id + "/members/" + HUGO + "/stay", "{\"stays\":false}"));
            assertThat(to(member(unmarked, HUGO))).isEqualTo("troop");
            assertThat(section(unmarked, CUBS).path("expected").asInt()).isEqualTo(cubs);
            // The seeded round's mark is its own.
            assertThat(member(view(PLANNED_BREZO), HUGO).path("stays").asBoolean()).isTrue();

            // Only current members: not a guardian, nor someone from another group; and stays is required.
            problem(marta("PUT", "/v1/kraal/rounds/" + id + "/members/" + ANA + "/stay", "{\"stays\":true}"), 404, "not-found");
            problem(marta("PUT", "/v1/kraal/rounds/" + id + "/members/" + NOA + "/stay", "{\"stays\":true}"), 404, "not-found");
            problem(marta("PUT", "/v1/kraal/rounds/" + id + "/members/" + HUGO + "/stay", "{}"), 400, "invalid-request");
            problem(marta("PUT", "/v1/kraal/rounds/" + OPEN_BREZO + "/members/" + HUGO + "/stay", "{\"stays\":true}"), 409,
                    "round-not-planned");
        } finally {
            forget(id);
        }
    }

    @Test
    void whoever_is_older_than_the_rovers_is_left_out_for_the_coordination() throws Exception {
        UUID id = plan(2030, null);
        try {
            JsonNode r = view(id);
            // Sofía (2008) would be 22: out, even if marked to stay. Daniel (2009), 21: still rovers.
            assertThat(member(r, SOFIA).path("outcome").asString()).isEqualTo("over-age");
            assertThat(member(r, SOFIA).path("to").isMissingNode()).isTrue();
            assertThat(to(member(r, DANIEL))).isEqualTo("rovers");
            JsonNode marked = read(marta("PUT", "/v1/kraal/rounds/" + id + "/members/" + SOFIA + "/stay", "{\"stays\":true}"));
            assertThat(member(marked, SOFIA).path("outcome").asString()).isEqualTo("over-age");
            JsonNode p = marked.path("preview");
            int overAge = 0;
            int renewing = 0;
            for (JsonNode m : p.path("members")) {
                if (m.path("outcome").asString().equals("renews")) {
                    renewing++;
                } else {
                    overAge++;
                }
            }
            assertThat(p.path("renewingMembers").asInt()).isEqualTo(renewing);
            assertThat(p.path("toResolve").asInt()).isEqualTo(overAge).isGreaterThanOrEqualTo(1);
            int expected = 0;
            for (JsonNode s : p.path("sections")) {
                expected += s.path("expected").asInt();
            }
            assertThat(expected).isEqualTo(renewing);
        } finally {
            forget(id);
        }
    }

    @Test
    void the_families_touched_count_siblings_once() throws Exception {
        List<UUID> two = familyOfTwo();
        UUID id = plan(2028, null);
        try {
            JsonNode p = view(id).path("preview");
            assertThat(member(view(id), two.get(0)).path("outcome").asString()).isEqualTo("renews");
            assertThat(member(view(id), two.get(1)).path("outcome").asString()).isEqualTo("renews");
            // The same count worked out here from the database: members who share a current guardian are one family.
            List<UUID> renewing = new ArrayList<>();
            for (JsonNode m : p.path("members")) {
                if (m.path("outcome").asString().equals("renews")) {
                    renewing.add(UUID.fromString(m.path("id").asString()));
                }
            }
            Map<UUID, UUID> family = new HashMap<>();
            renewing.forEach(m -> family.put(m, m));
            Map<UUID, UUID> firstOf = new HashMap<>();
            try (Connection c = DriverManager.getConnection(TestDatabase.url(), "groups_owner", "groups_owner");
                 Statement s = c.createStatement()) {
                s.execute("select set_config('app.tenant_id', '" + BREZO + "', false)");
                try (ResultSet rs = s.executeQuery("select member_id, guardian_id from groups.guardianship where valid_to is null")) {
                    while (rs.next()) {
                        UUID m = rs.getObject(1, UUID.class);
                        if (!family.containsKey(m)) {
                            continue;
                        }
                        UUID other = firstOf.putIfAbsent(rs.getObject(2, UUID.class), m);
                        if (other != null) {
                            family.put(root(family, m), root(family, other));
                        }
                    }
                }
            }
            Set<UUID> roots = new HashSet<>();
            renewing.forEach(m -> roots.add(root(family, m)));
            assertThat(p.path("families").asInt()).isEqualTo(roots.size()).isLessThan(renewing.size());
            assertThat(p.path("renewingMembers").asInt()).isEqualTo(renewing.size());
        } finally {
            forget(id);
        }
    }

    private static UUID root(Map<UUID, UUID> family, UUID x) {
        while (!family.get(x).equals(x)) {
            x = family.get(x);
        }
        return x;
    }

    // --- Opening the renewal ----------------------------------------------------------------------------------

    @Test
    void a_section_over_its_cap_is_seen_before_opening_the_renewal() throws Exception {
        UUID id = plan(2028, "[{\"sectionId\":\"" + TROOP + "\",\"capacity\":0}]");
        UUID other = null;
        try {
            JsonNode r = view(id);
            assertThat(section(r, TROOP).path("overCapacity").asBoolean()).isTrue();
            assertThat(section(r, TROOP).path("capacity").asInt()).isZero();
            assertThat(section(r, CUBS).path("overCapacity").asBoolean()).isFalse();
            assertThat(r.path("preview").path("overCapacity").asBoolean()).isTrue();

            JsonNode refused = problem(marta("POST", "/v1/kraal/rounds/" + id + "/open-renewal", "{}"), 409, "renewal-over-capacity");
            assertThat(refused.path("sectionIds").toString()).contains(TROOP.toString()).doesNotContain(CUBS.toString());
            problem(marta("POST", "/v1/kraal/rounds/" + id + "/open-renewal", "{\"acceptOverCapacity\":false}"), 409,
                    "renewal-over-capacity");
            assertThat(view(id).path("renewalOpenedAt").isMissingNode()).isTrue();
            assertThat(openedEvents(id)).isEqualTo("0");

            HttpResponse<String> opened = marta("POST", "/v1/kraal/rounds/" + id + "/open-renewal", "{\"acceptOverCapacity\":true}");
            assertThat(opened.statusCode()).as(opened.body()).isEqualTo(200);
            JsonNode o = read(opened);
            assertThat(o.path("status").asString()).isEqualTo("planned");
            assertThat(o.path("renewalOpenedAt").isMissingNode()).isFalse();
            assertThat(o.path("renewalOpenedBy").path("name").asString()).isEqualTo("Marta");
            assertThat(openedEvents(id)).isEqualTo("1");
            // The event carries the id and the dates, never who is in it.
            String event = asOwner("select envelope::text from groups.outbox where type = 'groups.round-opened.v1'"
                    + " and envelope::text like '%" + id + "%'");
            assertThat(event).contains("2028-09-01", "2029-08-31").doesNotContain(MARIO.toString()).doesNotContain("Mario");

            // Once open: dates and caps stay, it cannot be cancelled, the marks can still change.
            problem(marta("PUT", "/v1/kraal/rounds/" + id, "{\"version\":1," + fields("x", 2028, today().plusDays(20), null) + "}"), 409,
                    "renewal-already-open");
            problem(marta("POST", "/v1/kraal/rounds/" + id + "/cancel", null), 409, "renewal-already-open");
            assertThat(marta("PUT", "/v1/kraal/rounds/" + id + "/members/" + HUGO + "/stay", "{\"stays\":true}").statusCode())
                    .isEqualTo(200);
            // A single renewal open at a time.
            other = plan(2029, null);
            JsonNode busy = problem(marta("POST", "/v1/kraal/rounds/" + other + "/open-renewal", "{}"), 409, "renewal-already-open");
            assertThat(busy.path("roundId").asString()).isEqualTo(id.toString());
        } finally {
            forget(id);
            if (other != null) {
                forget(other);
            }
        }
    }

    @Test
    void opening_the_renewal_twice_duplicates_nothing() throws Exception {
        UUID id = plan(2028, null);
        try {
            String token = session("marta", BREZO);
            List<CompletableFuture<HttpResponse<String>>> opens = new ArrayList<>();
            for (int i = 0; i < 4; i++) {
                opens.add(CompletableFuture.supplyAsync(() -> {
                    try {
                        return submit("POST", "/v1/kraal/rounds/" + id + "/open-renewal", token, "{}");
                    } catch (Exception e) {
                        throw new IllegalStateException(e);
                    }
                }));
            }
            Set<String> openedAt = new HashSet<>();
            for (CompletableFuture<HttpResponse<String>> f : opens) {
                HttpResponse<String> r = f.join();
                assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
                openedAt.add(read(r).path("renewalOpenedAt").asString());
            }
            JsonNode again = read(marta("POST", "/v1/kraal/rounds/" + id + "/open-renewal", "{\"acceptOverCapacity\":true}"));
            openedAt.add(again.path("renewalOpenedAt").asString());
            assertThat(openedAt).hasSize(1);
            assertThat(openedEvents(id)).isEqualTo("1");
            assertThat(asOwner("select version from groups.round where id = '" + id + "'")).isEqualTo("2");
        } finally {
            forget(id);
        }
    }

    @Test
    void a_renewal_past_its_deadline_does_not_open() throws Exception {
        UUID id = Ids.newId();
        HttpResponse<String> created = marta("POST", "/v1/kraal/rounds", "{\"id\":\"" + id + "\"," + fields("2028–29", 2028,
                today(), null) + "}");
        assertThat(created.statusCode()).as(created.body()).isEqualTo(200);
        try {
            ((AdjustableClock) clock).set(today().plusDays(1).atTime(12, 0).atZone(MADRID).toInstant());
            problem(marta("POST", "/v1/kraal/rounds/" + id + "/open-renewal", "{}"), 409, "renewal-deadline-passed");
            assertThat(openedEvents(id)).isEqualTo("0");
        } finally {
            ((AdjustableClock) clock).reset();
            forget(id);
        }
    }

    // --- Earlier rounds, isolation and permissions ------------------------------------------------------------

    @Test
    void the_earlier_and_current_rounds_stay_listed() throws Exception {
        JsonNode list = read(marta("GET", "/v1/kraal/rounds", null)).path("rounds");
        Map<String, JsonNode> byId = new HashMap<>();
        list.forEach(r -> byId.put(r.path("id").asString(), r));
        assertThat(byId.get(OPEN_BREZO.toString()).path("status").asString()).isEqualTo("open");
        assertThat(byId.get(PLANNED_BREZO.toString()).path("status").asString()).isEqualTo("planned");
        assertThat(byId.get(PLANNED_BREZO.toString()).path("preview").isMissingNode()).isTrue();
        assertThat(byId).doesNotContainKey(PLANNED_DRAGO.toString());
        JsonNode open = view(OPEN_BREZO);
        assertThat(open.path("name").asString()).isEqualTo("2026–27");
        assertThat(open.path("preview").isMissingNode()).isTrue();
        assertThat(open.path("capacities")).hasSize(6);
        JsonNode planned = view(PLANNED_BREZO);
        assertThat(capacity(planned, TROOP).path("capacity").asInt()).isEqualTo(30);
        assertThat(planned.path("renewalDeadline").asString()).isEqualTo("2027-07-15");
    }

    @Test
    void another_group_never_sees_or_touches_a_round() throws Exception {
        String tomas = session("tomas", DRAGO);
        String path = "/v1/kraal/rounds/" + PLANNED_BREZO;
        problem(get(path, tomas), 404, "not-found");
        problem(submit("PUT", path, tomas, "{\"version\":1," + fields("x", 2027, today().plusDays(1), null) + "}"), 404, "not-found");
        problem(submit("PUT", path + "/members/" + MARIO + "/stay", tomas, "{\"stays\":true}"), 404, "not-found");
        problem(submit("POST", path + "/open-renewal", tomas, "{}"), 404, "not-found");
        problem(submit("POST", path + "/cancel", tomas, null), 404, "not-found");
        assertThat(get("/v1/kraal/rounds", tomas).body()).doesNotContain(PLANNED_BREZO.toString())
                .doesNotContain(OPEN_BREZO.toString()).contains(PLANNED_DRAGO.toString());
        // Drago's own: the renewal open and Noa marked to stay, and no Brezo member in its preview.
        JsonNode drago = read(get("/v1/kraal/rounds/" + PLANNED_DRAGO, tomas));
        assertThat(drago.path("renewalOpenedAt").isMissingNode()).isFalse();
        assertThat(member(drago, NOA).path("stays").asBoolean()).isTrue();
        assertThat(to(member(drago, NOA))).isEqualTo("cubs");
        assertThat(drago.toString()).doesNotContain(MARIO.toString()).doesNotContain(LUCIA.toString());
        // Marta on Drago's round and on Noa through Brezo's.
        problem(marta("GET", "/v1/kraal/rounds/" + PLANNED_DRAGO, null), 404, "not-found");
        problem(marta("PUT", "/v1/kraal/rounds/" + PLANNED_DRAGO + "/members/" + NOA + "/stay", "{\"stays\":false}"), 404,
                "not-found");
        for (String[] t : new String[][] {{"round", "id"}, {"round_section", "round_id"}, {"round_stay", "round_id"}}) {
            assertThat(as("groups_app", DRAGO, "select count(*) from groups." + t[0] + " where " + t[1] + " = '" + PLANNED_BREZO + "'"))
                    .isEqualTo("0");
            assertThat(as("groups_app", BREZO, "select count(*) from groups." + t[0] + " where " + t[1] + " = '" + PLANNED_DRAGO + "'"))
                    .isEqualTo("0");
        }
    }

    @Test
    void two_people_changing_the_same_round_lose_nothing_without_notice() throws Exception {
        UUID id = plan(2028, null);
        try {
            String path = "/v1/kraal/rounds/" + id;
            long read = view(id).path("version").asLong();
            String first = "{\"version\":" + read + "," + fields("Primera", 2028, today().plusDays(20),
                    "[{\"sectionId\":\"" + VENTURES + "\",\"capacity\":7}]") + "}";
            JsonNode saved = read(marta("PUT", path, first));
            long now = saved.path("version").asLong();
            assertThat(now).isGreaterThan(read);
            // The same again, as after losing the answer: nothing new is saved.
            HttpResponse<String> again = marta("PUT", path, first);
            assertThat(again.statusCode()).as(again.body()).isEqualTo(200);
            assertThat(read(again).path("version").asLong()).isEqualTo(now);

            // Over what was read before: refused, with the version it has now, also when only a cap is different.
            for (String other : List.of(
                    fields("Segunda", 2028, today().plusDays(30), null),
                    fields("Primera", 2028, today().plusDays(20), "[{\"sectionId\":\"" + VENTURES + "\",\"capacity\":null}]"))) {
                JsonNode late = problem(marta("PUT", path, "{\"version\":" + read + "," + other + "}"), 409, "round-changed");
                assertThat(late.path("version").asLong()).isEqualTo(now);
            }
            JsonNode kept = view(id);
            assertThat(kept.path("name").asString()).isEqualTo("Primera");
            assertThat(capacity(kept, VENTURES).path("capacity").asInt()).isEqualTo(7);

            // Nor is its renewal opened with dates that whoever opens it has not seen.
            problem(marta("POST", path + "/open-renewal", "{\"version\":" + read + ",\"acceptOverCapacity\":true}"), 409, "round-changed");
            assertThat(view(id).path("renewalOpenedAt").isMissingNode()).isTrue();

            // Two at the same time: one is saved and the other one is told.
            String token = session("marta", BREZO);
            List<CompletableFuture<Integer>> both = new ArrayList<>();
            for (String name : List.of("Una", "Otra")) {
                both.add(CompletableFuture.supplyAsync(() -> {
                    try {
                        return submit("PUT", path, token, "{\"version\":" + now + "," + fields(name, 2028, today().plusDays(20), null) + "}")
                                .statusCode();
                    } catch (Exception e) {
                        throw new IllegalStateException(e);
                    }
                }));
            }
            assertThat(both.stream().map(CompletableFuture::join).toList()).containsExactlyInAnyOrder(200, 409);
        } finally {
            forget(id);
        }
    }

    @Test
    void only_the_group_coordination_manages_rounds() throws Exception {
        String round = "/v1/kraal/rounds/" + PLANNED_BREZO;
        String[][] ops = {
                {"GET", "/v1/kraal/rounds", null},
                {"POST", "/v1/kraal/rounds", round(Ids.newId(), "x", 2028, null)},
                {"GET", round, null},
                {"PUT", round, "{\"version\":1," + fields("x", 2027, today().plusDays(1), null) + "}"},
                {"PUT", round + "/members/" + MARIO + "/stay", "{\"stays\":true}"},
                {"POST", round + "/open-renewal", "{}"},
                {"POST", round + "/cancel", null}};
        for (String key : List.of("pablo", "irene", "raul", "elena")) {
            String token = session(key, BREZO);
            for (String[] op : ops) {
                problem(submit(op[0], op[1], token, op[2]), 403, "forbidden");
            }
        }
        // A family person with the second step, and the coordination without it.
        String ana = session("ana", BREZO);
        String martaWithoutSecondStep = Tokens.of(SeedData.subject("marta"), sid());
        set(martaWithoutSecondStep, BREZO);
        for (String[] op : ops) {
            problem(submit(op[0], op[1], ana, op[2]), 403, "forbidden");
            problem(submit(op[0], op[1], martaWithoutSecondStep, op[2]), 403, "second-factor-required");
            assertThat(submit(op[0], op[1], null, op[2]).statusCode()).as(op[0] + " " + op[1]).isEqualTo(401);
        }
        // Nothing changed in the seeded round.
        JsonNode r = view(PLANNED_BREZO);
        assertThat(r.path("status").asString()).isEqualTo("planned");
        assertThat(r.path("renewalOpenedAt").isMissingNode()).isTrue();
        assertThat(member(r, MARIO).path("stays").asBoolean()).isFalse();
    }
}
