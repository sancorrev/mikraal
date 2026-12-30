package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Tuple;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.SyntheticGroups;
import app.mikraal.app.testing.SyntheticGroups.Adult;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.TestDatabase;
import java.net.http.HttpResponse;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 01, kraal web (S200): who works where and what they can open. A destination is offered to exactly those its
 * lists let in: it is compared with the real lists for every position, also in groups where something is missing.
 */
class KraalWorkspaceTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final ZoneId CANARY = ZoneId.of("Atlantic/Canary");

    /** What each destination opens (docs/diseno/guia-web-kraal.md), in the order of the menu. */
    static final Map<String, List<String>> LISTS = new LinkedHashMap<>();

    static {
        LISTS.put("applications", List.of("/v1/kraal/enrollments", "/v1/kraal/change-requests"));
        LISTS.put("roster", List.of("/v1/kraal/members"));
        LISTS.put("families", List.of("/v1/kraal/link-requests"));
        LISTS.put("documents", List.of("/v1/kraal/document-types"));
        LISTS.put("communication", List.of("/v1/kraal/notices", "/v1/kraal/announcements"));
        LISTS.put("activities", List.of("/v1/kraal/activities?from=2027-01-01&to=2027-12-31"));
        LISTS.put("payments", List.of("/v1/kraal/payments", "/v1/kraal/fees", "/v1/kraal/payment-plans"));
        LISTS.put("settings", List.of("/v1/kraal/settings"));
    }

    @MockitoSpyBean
    Permissions permissions;

    final List<Group> created = new ArrayList<>();

    @AfterEach
    void remove() throws Exception {
        SyntheticGroups.remove(created);
    }

    String session(String subject, UUID group) throws Exception {
        String token = Tokens.withSecondFactor(subject, sid());
        HttpResponse<String> r = submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + group + "\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return token;
    }

    String seeded(String key, String group) throws Exception {
        return session(SeedData.subject(key), SeedData.group(group));
    }

    JsonNode workspace(String token) throws Exception {
        HttpResponse<String> r = get("/v1/kraal/workspace", token);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return JSON.readTree(r.body());
    }

    static List<String> texts(JsonNode array) {
        List<String> r = new ArrayList<>();
        array.forEach(n -> r.add(n.asString()));
        return r;
    }

    /** What the lists themselves let in, asked one by one. */
    List<String> whatItsListsLetIn(String token) throws Exception {
        List<String> r = new ArrayList<>();
        for (Map.Entry<String, List<String>> d : LISTS.entrySet()) {
            boolean in = false;
            for (String list : d.getValue()) {
                HttpResponse<String> answer = get(list, token);
                assertThat(answer.statusCode()).as(list + ": " + answer.body()).isIn(200, 403);
                in |= answer.statusCode() == 200;
            }
            if (in) {
                r.add(d.getKey());
            }
        }
        return r;
    }

    void offers(String token, String... destinations) throws Exception {
        List<String> offered = texts(workspace(token).path("destinations"));
        assertThat(offered).containsExactly(destinations);
        assertThat(offered).isEqualTo(whatItsListsLetIn(token));
    }

    @Test
    void each_position_is_offered_exactly_what_its_lists_let_in() throws Exception {
        offers(seeded("marta", "brezo"), "applications", "roster", "families", "documents", "communication", "activities", "payments", "settings");
        offers(seeded("pablo", "brezo"), "applications", "roster", "families", "documents", "communication", "activities");
        offers(seeded("irene", "brezo"), "applications", "roster", "documents", "communication", "activities");
        offers(seeded("raul", "brezo"), "roster", "documents", "communication", "activities");
        offers(seeded("elena", "brezo"), "payments");
        offers(seeded("tomas", "drago"), "applications", "roster", "families", "documents", "communication", "activities", "payments", "settings");
        offers(seeded("carmen", "drago"), "roster", "documents", "communication", "activities");
    }

    @Test
    void also_in_a_group_that_has_just_started_without_members() throws Exception {
        Group g = SyntheticGroups.create(permissions, 1, 0, LocalDate.now(CANARY).plusDays(30), CANARY).getFirst();
        created.add(g);
        offers(session(g.coordinator().subject(), g.id()), "applications", "roster", "families", "documents", "communication", "activities", "payments", "settings");
        offers(session(g.secretary().subject(), g.id()), "applications", "roster", "families", "documents", "communication", "activities");
        offers(session(g.cubsCoordinator().subject(), g.id()), "applications", "roster", "documents", "communication", "activities");
    }

    @Test
    void a_position_in_another_group_opens_nothing_in_this_one() throws Exception {
        List<Group> two = SyntheticGroups.create(permissions, 2, 1, LocalDate.now(CANARY).plusDays(30), CANARY);
        created.addAll(two);
        Group here = two.get(0);
        Group there = two.get(1);
        Adult secretaryThere = there.secretary();
        alsoTreasurer(secretaryThere, here);
        String token = session(secretaryThere.subject(), here.id());
        offers(token, "payments");
        JsonNode w = workspace(token);
        assertThat(w.path("group").path("id").asString()).isEqualTo(here.id().toString());
        assertThat(w.path("roles").toString()).isEqualTo("[{\"role\":\"treasurer\"}]");
        assertThat(w.toString()).doesNotContain(there.id().toString()).doesNotContain(there.name());
        offers(session(secretaryThere.subject(), there.id()), "applications", "roster", "families", "documents", "communication", "activities");
    }

    void alsoTreasurer(Adult who, Group g) throws Exception {
        UUID person = Ids.newId();
        try (Connection c = TestDatabase.superuser(TestDatabase.url())) {
            run(c, "insert into groups.person select (jsonb_populate_record(p, jsonb_build_object('id', ?::uuid, 'tenant_id', ?::uuid))).* "
                    + "from groups.person p where p.id = ?", person, g.id(), who.person());
            run(c, "insert into access.account_person (id, tenant_id, account_id, person_id, valid_from) values (?, ?, ?, ?, now() - interval '1 day')",
                    Ids.newId(), g.id(), who.account(), person);
            run(c, "insert into groups.position (id, tenant_id, person_id, type, valid_from) values (?, ?, ?, 'treasurer', now() - interval '1 day')",
                    Ids.newId(), g.id(), person);
        }
        permissions.grant(List.of(Tuple.of(FgaObject.account(who.account()), Relations.TREASURY, FgaObject.group(g.id()))));
    }

    static void run(Connection c, String sql, Object... params) throws Exception {
        try (PreparedStatement p = c.prepareStatement(sql)) {
            for (int i = 0; i < params.length; i++) {
                p.setObject(i + 1, params[i]);
            }
            assertThat(p.executeUpdate()).isEqualTo(1);
        }
    }

    @Test
    void it_says_the_group_its_zone_the_open_round_and_the_position_with_its_section() throws Exception {
        JsonNode marta = workspace(seeded("marta", "brezo"));
        assertThat(marta.path("group").path("name").asString()).isEqualTo(SeedData.groupNode("brezo").text("name"));
        assertThat(marta.path("group").path("timeZone").asString()).isEqualTo("Europe/Madrid");
        assertThat(marta.path("round").path("name").asString()).isNotBlank();
        assertThat(marta.path("roles").toString()).isEqualTo("[{\"role\":\"group_coordinator\"}]");

        JsonNode irene = workspace(seeded("irene", "brezo"));
        assertThat(irene.path("roles")).hasSize(1);
        assertThat(irene.path("roles").get(0).path("role").asString()).isEqualTo("section_coordinator");
        assertThat(irene.path("roles").get(0).path("section").path("id").asString()).isEqualTo(SeedData.section("brezo", "troop").toString());
        assertThat(irene.path("roles").get(0).path("section").path("type").asString()).isEqualTo("troop");

        assertThat(workspace(seeded("tomas", "drago")).path("group").path("timeZone").asString()).isEqualTo("Atlantic/Canary");
    }

    @Test
    void without_an_open_round_it_is_missing() throws Exception {
        Group g = SyntheticGroups.create(permissions, 1, 0, LocalDate.now(CANARY).plusDays(30), CANARY).getFirst();
        created.add(g);
        String token = session(g.coordinator().subject(), g.id());
        assertThat(workspace(token).path("round").path("id").asString()).isEqualTo(g.open().toString());
        try (Connection c = TestDatabase.superuser(TestDatabase.url())) {
            run(c, "update groups.round set status = 'closed' where id = ?", g.open());
        }
        assertThat(workspace(token).has("round")).isFalse();
    }

    @Test
    void a_position_that_has_ended_no_longer_opens_it() throws Exception {
        Group g = SyntheticGroups.create(permissions, 1, 0, LocalDate.now(CANARY).plusDays(30), CANARY).getFirst();
        created.add(g);
        String token = session(g.coordinator().subject(), g.id());
        workspace(token);
        try (Connection c = TestDatabase.superuser(TestDatabase.url())) {
            run(c, "update groups.position set valid_to = now() where tenant_id = ? and person_id = ?", g.id(), g.coordinator().person());
        }
        problem(get("/v1/kraal/workspace", token), 403, "not-linked-to-group");
    }

    @Test
    void families_people_without_second_factor_without_group_or_without_session_do_not_get_in() throws Exception {
        problem(get("/v1/kraal/workspace", seeded("ana", "brezo")), 403, "not-linked-to-group");
        problem(get("/v1/kraal/workspace", Tokens.withSecondFactor(SeedData.subject("marta"), sid())), 409, "no-active-group");
        problem(get("/v1/kraal/workspace", Tokens.of(SeedData.subject("marta"), sid())), 403, "second-factor-required");
        problem(get("/v1/kraal/workspace", null), 401, "unauthenticated");
    }

    @Test
    void everything_is_asked_in_a_single_trip() throws Exception {
        String marta = seeded("marta", "brezo");
        clearInvocations(permissions);
        workspace(marta);
        verify(permissions, times(1)).allowed(any(), any());
        verify(permissions, never()).can(any(), any(), any());
        verify(permissions, never()).objectsWith(any(), any(), any());
    }
}
