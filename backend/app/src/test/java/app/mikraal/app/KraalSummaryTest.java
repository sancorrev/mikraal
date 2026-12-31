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
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.seed.Seed;
import app.mikraal.platform.testing.TestDatabase;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.Statement;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Package 09, second part: the kraal web's summary. Each number must be the number of rows its inbox shows the same
 * person, so every test compares the summary with the inbox it links to, for each position, and acts through the API
 * (deliver, decide) to see the number move. New families of Brezo's troop, besides the seed. Made-up data only.
 */
class KraalSummaryTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final UUID BREZO = SeedData.group("brezo");
    static final UUID DRAGO = SeedData.group("drago");
    static final UUID TROOP = SeedData.section("brezo", "troop");
    static final UUID VENTURES = SeedData.section("brezo", "ventures");
    static final String ALL_RIGHTS = "[\"view\",\"documents\",\"sign\",\"pay\",\"notices\",\"pickup\"]";
    static final UUID HEALTH_CARD = SeedData.groupNode("brezo").list("document_types").stream()
            .filter(t -> t.text("key").equals("health-card")).findFirst().orElseThrow().id("id");
    static final UUID IDENTITY = SeedData.groupNode("brezo").list("document_types").stream()
            .filter(t -> t.text("key").equals("identity-document")).findFirst().orElseThrow().id("id");

    /** Where each inbox is and the name of its list. */
    static final Map<String, String[]> INBOXES = Map.of(
            "enrollments", new String[] {"/v1/kraal/enrollments", "enrollments", "submittedAt"},
            "link-requests", new String[] {"/v1/kraal/link-requests", "requests", "createdAt"},
            "documents", new String[] {"/v1/kraal/change-requests", "changeRequests", "submittedAt"},
            "health", new String[] {"/v1/kraal/health-change-requests", "changeRequests", "submittedAt"},
            "data-changes", new String[] {"/v1/kraal/data-change-requests", "changeRequests", "submittedAt"},
            "renewal-tracking", new String[] {"/v1/kraal/rounds/{roundId}/tracking", "sections", "decidedAt"},
            "payments", new String[] {"/v1/kraal/payments", "payments", "sentAt"},
            "rights-requests", new String[] {"/v1/kraal/rights-requests", "requests", "submittedAt"});

    @Autowired
    TestSetup.TestReviewQueue testQueue;

    @Autowired
    Permissions permissions;

    @AfterEach
    void reset() {
        testQueue.reset();
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    HttpResponse<String> call(String method, String path, String token, String json) throws Exception {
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

    void set(String token, UUID group) throws Exception {
        HttpResponse<String> r = submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + group + "\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
    }

    JsonNode summary(String token) throws Exception {
        HttpResponse<String> r = call("GET", "/v1/kraal/summary", token, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    static Map<String, JsonNode> areas(JsonNode summary) {
        Map<String, JsonNode> r = new LinkedHashMap<>();
        summary.path("areas").forEach(a -> r.put(a.path("key").asString(), a));
        return r;
    }

    static int count(JsonNode summary, String key) {
        JsonNode a = areas(summary).get(key);
        assertThat(a).as("area %s in %s", key, summary).isNotNull();
        return a.path("count").asInt();
    }

    /** The rows the inbox of an area shows, with the summary's filter. */
    List<JsonNode> inbox(String token, JsonNode area) throws Exception {
        String[] where = INBOXES.get(area.path("inbox").path("name").asString());
        assertThat(where).as(area.toString()).isNotNull();
        if (where[0].contains("{roundId}")) {
            // Package 10: the tracking of the round with the renewal open, those with the status of the filter.
            JsonNode filter = area.path("inbox").path("filter");
            List<JsonNode> rows = new ArrayList<>();
            if (filter.path("roundId").isMissingNode()) {
                return rows;
            }
            HttpResponse<String> r = call("GET", where[0].replace("{roundId}", filter.path("roundId").asString()), token, null);
            assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
            read(r).path("sections").forEach(sec -> sec.path("members").forEach(m -> {
                if (m.path("status").asString().equals(filter.path("status").asString())) {
                    rows.add(m);
                }
            }));
            return rows;
        }
        String query = area.path("inbox").path("filter").properties().stream()
                .map(e -> e.getKey() + "=" + e.getValue().asString()).collect(Collectors.joining("&"));
        HttpResponse<String> r = call("GET", where[0] + (query.isEmpty() ? "" : "?" + query), token, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        List<JsonNode> rows = new ArrayList<>();
        read(r).path(where[1]).forEach(rows::add);
        return rows;
    }

    /** Every area of the summary has the number of rows and the oldest date of the inbox it opens. */
    void matchesInboxes(String token) throws Exception {
        JsonNode s = summary(token);
        assertThat(s.path("complete").asBoolean()).isTrue();
        for (JsonNode area : s.path("areas")) {
            List<JsonNode> rows = inbox(token, area);
            assertThat(area.path("count").asInt()).as("%s: %s", area.path("key").asString(), rows).isEqualTo(rows.size());
            String field = INBOXES.get(area.path("inbox").path("name").asString())[2];
            String oldest = rows.stream().map(x -> x.path(field).asString()).filter(v -> !v.isEmpty())
                    .map(java.time.Instant::parse).min(java.util.Comparator.naturalOrder()).map(Object::toString).orElse(null);
            if (oldest == null) {
                assertThat(area.hasNonNull("oldestSince")).as(area.toString()).isFalse();
            } else {
                assertThat(java.time.Instant.parse(area.path("oldestSince").asString()).toString()).isEqualTo(oldest);
            }
        }
    }

    record Family(String mother, List<UUID> children) {
    }

    /** The secretary registers children of a section with the same guardian, who gets an account. */
    Family family(int children, UUID section, String birthYear) throws Exception {
        UUID mother = Ids.newId();
        String surnames = "Resumen " + mother.toString().substring(24);
        List<UUID> ids = new ArrayList<>();
        String pablo = session("pablo", BREZO);
        for (int i = 0; i < children; i++) {
            UUID member = Ids.newId();
            HttpResponse<String> r = submit("POST", "/v1/kraal/members", pablo, "{\"id\":\"" + member + "\",\"name\":\"Hijo "
                    + i + "\",\"surnames\":\"" + surnames + "\",\"birthDate\":\"" + birthYear + "-03-10\",\"sectionId\":\"" + section
                    + "\",\"guardians\":[{\"id\":\"" + mother + "\",\"name\":\"Madre\",\"surnames\":\"" + surnames
                    + "\",\"relationship\":\"mother\",\"rights\":" + ALL_RIGHTS + "}]}");
            assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
            ids.add(member);
        }
        String subject = UUID.randomUUID().toString();
        String email = "summary-" + subject.substring(0, 8) + "@example.com";
        String token = Tokens.with(subject, sid(), Map.of("email", email, "email_verified", true));
        HttpResponse<String> acc = submit("POST", "/v1/accounts", token,
                "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}");
        assertThat(acc.statusCode()).as(acc.body()).isEqualTo(201);
        UUID invitation = Ids.newId();
        HttpResponse<String> inv = submit("POST", "/v1/kraal/invitations", pablo, "{\"invitations\":[{\"id\":\"" + invitation
                + "\",\"personId\":\"" + mother + "\",\"email\":\"" + email + "\"}]}");
        assertThat(inv.statusCode()).as(inv.body()).isEqualTo(200);
        HttpResponse<String> ok = submit("POST", "/v1/invitations/accept", token, "{\"invitationId\":\"" + invitation + "\"}");
        assertThat(ok.statusCode()).as(ok.body()).isEqualTo(200);
        String family = Tokens.with(subject, sid(), Map.of("email", email, "email_verified", true));
        set(family, BREZO);
        return new Family(family, ids);
    }

    /** Uploads a one-page PDF and delivers it as a document of that type; returns the change request. */
    UUID deliver(String token, UUID member, UUID type, LocalDate expiresOn) throws Exception {
        UUID file = Ids.newId();
        byte[] bytes = "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n"
                .getBytes(StandardCharsets.US_ASCII);
        HttpResponse<String> u = call("POST", "/v1/family/files", token, "{\"id\":\"" + file + "\",\"memberId\":\"" + member
                + "\",\"documentTypeId\":\"" + type + "\",\"mimeType\":\"application/pdf\",\"size\":" + bytes.length
                + ",\"name\":\"doc.pdf\"}");
        assertThat(u.statusCode()).as(u.body()).isEqualTo(200);
        JsonNode upload = read(u);
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(upload.path("uploadUrl").asString()))
                .PUT(HttpRequest.BodyPublishers.ofByteArray(bytes));
        upload.path("headers").properties().forEach(e -> b.header(e.getKey(), e.getValue().asString()));
        assertThat(http.send(b.build(), HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(200);
        UUID request = Ids.newId();
        HttpResponse<String> r = call("POST", "/v1/family/change-requests", token, "{\"id\":\"" + request + "\",\"memberId\":\""
                + member + "\",\"documentTypeId\":\"" + type + "\",\"fileIds\":[\"" + file + "\"]"
                + (expiresOn == null ? "" : ",\"expiresOn\":\"" + expiresOn + "\"") + "}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return request;
    }

    UUID dataChange(String token, UUID member) throws Exception {
        UUID id = Ids.newId();
        HttpResponse<String> r = call("POST", "/v1/family/children/" + member + "/data-change-requests", token,
                "{\"id\":\"" + id + "\",\"fields\":[\"phone\"],\"before\":{},\"value\":{\"phone\":\"600 000 333\"}}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return id;
    }

    // --- Criteria ---------------------------------------------------------------------------------------------

    @Test
    void each_area_is_what_its_inbox_shows_for_each_position() throws Exception {
        // Something open in every area of Brezo, besides what the seed has.
        Family f = family(1, TROOP, "2013");
        deliver(f.mother(), f.children().get(0), HEALTH_CARD, LocalDate.now().plusYears(1));
        dataChange(f.mother(), f.children().get(0));

        String marta = session("marta", BREZO);
        String pablo = session("pablo", BREZO);
        String irene = session("irene", BREZO);
        // Who decides what (S50, S55, S76, S86), always in the same order.
        assertThat(areas(summary(marta)).keySet())
                .containsExactly("rights-requests", "enrollments", "waitlist", "link-requests", "documents", "health", "data-changes",
                        "renewal-not-continuing", "payments");
        assertThat(areas(summary(pablo)).keySet())
                .containsExactly("rights-requests", "link-requests", "documents", "data-changes", "renewal-not-continuing");
        assertThat(areas(summary(irene)).keySet()).containsExactly("enrollments", "waitlist", "documents", "health");
        for (String token : List.of(marta, pablo, irene, session("tomas", DRAGO))) {
            matchesInboxes(token);
        }
        JsonNode docs = areas(summary(irene)).get("documents");
        assertThat(docs.path("inbox").path("name").asString()).isEqualTo("documents");
        assertThat(docs.path("inbox").path("filter").path("status").asString()).isEqualTo("submitted");
        assertThat(areas(summary(marta)).get("waitlist").path("inbox").path("filter").path("status").asString())
                .isEqualTo("waitlisted");
    }

    @Test
    void the_secretary_does_not_count_medical_documents_nor_health_and_deciding_lowers_the_number_at_once() throws Exception {
        Family f = family(1, TROOP, "2013");
        UUID child = f.children().get(0);
        String pablo = session("pablo", BREZO);
        String irene = session("irene", BREZO);
        int secretary = count(summary(pablo), "documents");
        int coordinator = count(summary(irene), "documents");

        // A health card is medical, reviewed by the section coordination: the secretary does not count it.
        UUID card = deliver(f.mother(), child, HEALTH_CARD, LocalDate.now().plusYears(1));
        assertThat(count(summary(pablo), "documents")).isEqualTo(secretary);
        assertThat(count(summary(irene), "documents")).isEqualTo(coordinator + 1);
        // An identity document is reviewed by the secretary: the section coordinator does not count it.
        UUID id = deliver(f.mother(), child, IDENTITY, null);
        assertThat(count(summary(pablo), "documents")).isEqualTo(secretary + 1);
        assertThat(count(summary(irene), "documents")).isEqualTo(coordinator + 1);

        // Deciding lowers it at once.
        assertThat(submit("POST", "/v1/kraal/change-requests/" + card + "/approve", irene, null).statusCode()).isEqualTo(200);
        assertThat(count(summary(irene), "documents")).isEqualTo(coordinator);
        assertThat(submit("POST", "/v1/kraal/change-requests/" + id + "/reject", pablo, "{\"familyMessage\":\"Ilegible\"}")
                .statusCode()).isEqualTo(200);
        assertThat(count(summary(pablo), "documents")).isEqualTo(secretary);

        // Data changes: the secretary decides them, the section coordination does not see the area.
        int data = count(summary(pablo), "data-changes");
        UUID change = dataChange(f.mother(), child);
        assertThat(count(summary(pablo), "data-changes")).isEqualTo(data + 1);
        assertThat(areas(summary(irene))).doesNotContainKey("data-changes");
        HttpResponse<String> resolved = submit("POST", "/v1/kraal/data-change-requests/" + change + "/resolve", pablo,
                "{\"decisions\":[{\"field\":\"phone\",\"decision\":\"approve\"}]}");
        assertThat(resolved.statusCode()).as(resolved.body()).isEqualTo(200);
        assertThat(count(summary(pablo), "data-changes")).isEqualTo(data);

        // Nothing about health: no names, no content.
        assertThat(summary(irene).toString()).doesNotContain("Resumen", "Tarjeta", "600 000 333");
    }

    @Test
    void with_an_area_down_the_rest_loads_and_it_never_says_complete() throws Exception {
        String marta = session("marta", BREZO);
        int before = areas(summary(marta)).size();
        testQueue.fail = true;
        JsonNode s = summary(marta);
        assertThat(s.path("complete").asBoolean()).isFalse();
        assertThat(s.path("unavailable").toString()).isEqualTo("[\"test\"]");
        assertThat(areas(s)).hasSize(before);
        assertThat(s.toString()).doesNotContain("Lucía");
    }

    @Test
    void another_group_never_counts_anything_of_brezo() throws Exception {
        String tomas = session("tomas", DRAGO);
        JsonNode before = summary(tomas);
        Family f = family(1, TROOP, "2013");
        deliver(f.mother(), f.children().get(0), HEALTH_CARD, LocalDate.now().plusYears(1));
        deliver(f.mother(), f.children().get(0), IDENTITY, null);
        dataChange(f.mother(), f.children().get(0));
        JsonNode after = summary(tomas);
        assertThat(after.path("areas")).isEqualTo(before.path("areas"));
        matchesInboxes(tomas);
    }

    @Test
    void who_can_read_the_summary_and_who_cannot() throws Exception {
        // Without a session: 401. Without the second factor (a family session): 403, like every kraal route.
        assertThat(call("GET", "/v1/kraal/summary", null, null).statusCode()).isEqualTo(401);
        String noSecondFactor = Tokens.of(SeedData.subject("marta"), sid());
        set(noSecondFactor, BREZO);
        problem(call("GET", "/v1/kraal/summary", noSecondFactor, null), 403, "second-factor-required");
        // A scouter decides nothing here: an empty list, which is not «nothing pending» of an area.
        JsonNode s = summary(session("raul", BREZO));
        assertThat(s.path("areas").size()).isZero();
        assertThat(s.path("complete").asBoolean()).isTrue();
        // The treasurer, only the money.
        assertThat(areas(summary(session("elena", BREZO))).keySet()).containsExactly("payments");
    }

    /** The areas each position of the seed decides (S50, S55, S76, S86, S108), in the order they are shown. */
    static final Map<String, List<String>> AREAS = Map.of(
            "group-coordinator", List.of("rights-requests", "enrollments", "waitlist", "link-requests", "documents", "health", "data-changes",
                    "renewal-not-continuing", "payments"),
            "secretary", List.of("rights-requests", "link-requests", "documents", "data-changes", "renewal-not-continuing"),
            "section-coordinator", List.of("enrollments", "waitlist", "documents", "health"),
            "treasurer", List.of("payments"),
            "scouter", List.of());

    static JsonNode withoutTime(JsonNode summary) {
        ((ObjectNode) summary).remove("generatedAt");
        return summary;
    }

    @Test
    void every_position_of_the_seed_gets_its_areas_with_the_numbers_of_its_inboxes() throws Exception {
        Family f = family(1, TROOP, "2013");
        deliver(f.mother(), f.children().get(0), HEALTH_CARD, LocalDate.now().plusYears(1));
        deliver(f.mother(), f.children().get(0), IDENTITY, null);
        dataChange(f.mother(), f.children().get(0));
        int positions = 0;
        for (String group : List.of("brezo", "drago")) {
            for (Seed.Node p : SeedData.groupNode(group).list("positions")) {
                String who = p.text("person");
                String token = session(who, SeedData.group(group));
                assertThat(areas(summary(token)).keySet()).as(who).containsExactlyElementsOf(AREAS.get(p.text("position")));
                matchesInboxes(token);
                positions++;
            }
        }
        assertThat(positions).isGreaterThanOrEqualTo(7);
    }

    @Test
    void a_permission_withdrawn_is_noticed_in_the_next_summary() throws Exception {
        String irene = session("irene", BREZO);
        JsonNode before = withoutTime(summary(irene));
        assertThat(areas(before)).isNotEmpty();
        // Only in OpenFGA, which is who decides: the row of the position still says so.
        List<Tuple> position = List.of(Tuple.of(FgaObject.account(SeedData.accountId("irene")), Relations.COORDINATOR,
                FgaObject.section(TROOP)));
        permissions.withdraw(position);
        try {
            assertThat(areas(summary(irene))).isEmpty();
        } finally {
            permissions.grant(position);
        }
        assertThat(withoutTime(summary(irene))).isEqualTo(before);
    }

    @Test
    void two_groups_at_once_never_mix() throws Exception {
        // The summaries of three positions of two groups, many times on the same few server threads and connections.
        Family f = family(1, TROOP, "2013");
        deliver(f.mother(), f.children().get(0), HEALTH_CARD, LocalDate.now().plusYears(1));
        dataChange(f.mother(), f.children().get(0));
        List<String> tokens = List.of(session("marta", BREZO), session("tomas", DRAGO), session("irene", BREZO));
        List<JsonNode> alone = new ArrayList<>();
        for (String token : tokens) {
            alone.add(withoutTime(summary(token)));
        }
        assertThat(alone.get(0)).isNotEqualTo(alone.get(1)).isNotEqualTo(alone.get(2));
        try (ExecutorService pool = Executors.newFixedThreadPool(16)) {
            List<Future<JsonNode>> all = new ArrayList<>();
            for (int i = 0; i < 210; i++) {
                String token = tokens.get(i % tokens.size());
                all.add(pool.submit(() -> withoutTime(summary(token))));
            }
            for (int i = 0; i < all.size(); i++) {
                assertThat(all.get(i).get()).isEqualTo(alone.get(i % tokens.size()));
            }
        }
    }

    @Test
    void with_the_table_of_one_area_unreadable_only_that_area_is_missing() throws Exception {
        String marta = session("marta", BREZO);
        Map<String, JsonNode> whole = areas(summary(marta));
        Map<String, List<String>> tables = Map.of(
                "enrollment_application", List.of("enrollments", "waitlist"),
                "link_request", List.of("link-requests"),
                "change_request", List.of("documents"),
                "health_change_request", List.of("health"),
                "member_data_change_request", List.of("data-changes"),
                "round", List.of("renewal-not-continuing"));
        for (Map.Entry<String, List<String>> t : tables.entrySet()) {
            try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement s = c.createStatement()) {
                s.execute("revoke select on groups." + t.getKey() + " from groups_app");
                try {
                    JsonNode summary = summary(marta);
                    assertThat(summary.path("unavailable")).extracting(JsonNode::asString).as(t.getKey())
                            .containsExactlyElementsOf(t.getValue());
                    assertThat(summary.path("complete").asBoolean()).isFalse();
                    Map<String, JsonNode> rest = new LinkedHashMap<>(whole);
                    t.getValue().forEach(rest::remove);
                    assertThat(areas(summary)).as(t.getKey()).isEqualTo(rest);
                } finally {
                    s.execute("grant select on groups." + t.getKey() + " to groups_app");
                }
            }
        }
        assertThat(summary(marta).path("complete").asBoolean()).isTrue();
    }

    @Test
    void p95_is_below_500_ms_with_100_open_requests() throws Exception {
        // 100 members of the ventures with one guardian, each with an open data change.
        Family f = family(100, VENTURES, "2010");
        for (UUID child : f.children()) {
            dataChange(f.mother(), child);
        }
        String marta = session("marta", BREZO);
        assertThat(count(summary(marta), "data-changes")).isGreaterThanOrEqualTo(100);
        for (int i = 0; i < 5; i++) {
            summary(marta);
        }
        List<Long> ms = new ArrayList<>();
        for (int i = 0; i < 40; i++) {
            long start = System.nanoTime();
            summary(marta);
            ms.add((System.nanoTime() - start) / 1_000_000);
        }
        ms.sort(Long::compare);
        long p95 = ms.get((int) Math.ceil(ms.size() * 0.95) - 1);
        assertThat(p95).as("p95 in ms, all: %s", ms).isLessThan(500);
    }
}
