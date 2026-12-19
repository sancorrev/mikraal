package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.TestSetup;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.TestDatabase;
import java.net.http.HttpResponse;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Package 02: signup, my account, contexts, active group, closing sessions and the kraal second factor. */
class AccountsAndSessionsTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final String VERSION = "DRAFT-2026-12";

    @Autowired
    TestSetup.FakeProvider provider;

    static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    static String newPerson(String subject, boolean verified) {
        return Tokens.with(subject, sid(), Map.of("email", subject.substring(0, 8) + ".new@example.com", "email_verified", verified));
    }

    static String registration(UUID id, boolean adult, String version) {
        return "{\"id\":\"" + id + "\",\"adult\":" + adult + ",\"termsVersion\":\"" + version + "\"}";
    }

    String token(String key) {
        return Tokens.of(SeedData.subject(key), sid());
    }

    // --- Terms and signup ---

    @Test
    void current_terms_are_visible_without_session_and_are_a_draft() throws Exception {
        HttpResponse<String> r = get("/v1/terms/current", null);
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(read(r).path("version").asString()).isEqualTo(VERSION);
        assertThat(read(r).path("draft").asBoolean()).isTrue();
    }

    @Test
    void signup_creates_the_account_once_publishes_the_event_without_personal_data_and_grants_nothing() throws Exception {
        String subject = UUID.randomUUID().toString();
        String token = newPerson(subject, true);
        problem(get("/v1/accounts/me", token), 404, "signup-pending");

        UUID id = Ids.newId();
        HttpResponse<String> r = submit("POST", "/v1/accounts", token, registration(id, true, VERSION));
        assertThat(r.statusCode()).isEqualTo(201);
        assertThat(read(r).path("id").asString()).isEqualTo(id.toString());
        assertThat(read(r).path("email").asString()).endsWith(".new@example.com");
        assertThat(read(r).path("dataComplete").asBoolean()).isFalse();
        assertThat(read(r).path("terms").path("version").asString()).isEqualTo(VERSION);

        // Idempotent: repeating (even with another id) returns the same account.
        HttpResponse<String> other = submit("POST", "/v1/accounts", token, registration(Ids.newId(), true, VERSION));
        assertThat(other.statusCode()).isEqualTo(200);
        assertThat(read(other).path("id").asString()).isEqualTo(id.toString());

        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "access_owner", "access_owner");
             Statement s = c.createStatement();
             ResultSet rs = s.executeQuery("select count(*), max(envelope::text) from access.account_outbox where account_id = '" + id + "'")) {
            rs.next();
            assertThat(rs.getInt(1)).isEqualTo(1);
            assertThat(rs.getString(2)).contains("access.account-created.v1").contains(id.toString())
                    .doesNotContain("@example.com").doesNotContain("tenantid");
        }

        // Creating an account grants access to no group.
        JsonNode contexts = read(get("/v1/accounts/me/contexts", token));
        assertThat(contexts.path("contexts").size()).isZero();
        problem(submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + SeedData.group("brezo") + "\"}"),
                403, "not-linked-to-group");
    }

    @Test
    void no_signup_without_verified_email() throws Exception {
        String subject = UUID.randomUUID().toString();
        String token = newPerson(subject, false);
        problem(submit("POST", "/v1/accounts", token, registration(Ids.newId(), true, VERSION)), 403, "email-not-verified");
        problem(get("/v1/accounts/me", token), 404, "signup-pending");
    }

    @Test
    void signup_requires_adulthood_and_current_terms() throws Exception {
        String token = newPerson(UUID.randomUUID().toString(), true);
        problem(submit("POST", "/v1/accounts", token, registration(Ids.newId(), false, VERSION)), 400, "adulthood-not-confirmed");
        JsonNode n = problem(submit("POST", "/v1/accounts", token, registration(Ids.newId(), true, "DRAFT-2025-01")),
                409, "terms-outdated");
        assertThat(n.path("currentVersion").asString()).isEqualTo(VERSION);
        problem(submit("POST", "/v1/accounts", token, "{\"id\":\"" + Ids.newId() + "\"}"), 400, "invalid-request");
        problem(get("/v1/accounts/me", token), 404, "signup-pending");
    }

    @Test
    void without_session_there_is_nothing_and_another_accounts_id_gives_conflict() throws Exception {
        problem(submit("POST", "/v1/accounts", null, registration(Ids.newId(), true, VERSION)), 401, "unauthenticated");
        problem(get("/v1/accounts/me", null), 401, "unauthenticated");
        problem(get("/v1/accounts/me/contexts", null), 401, "unauthenticated");
        problem(submit("DELETE", "/v1/accounts/me/sessions", null, null), 401, "unauthenticated");
        problem(submit("PUT", "/v1/session/context", null, "{\"groupId\":\"" + Ids.newId() + "\"}"), 401, "unauthenticated");
        problem(submit("PATCH", "/v1/accounts/me", null, "{\"name\":\"X\"}"), 401, "unauthenticated");

        String token = newPerson(UUID.randomUUID().toString(), true);
        problem(submit("POST", "/v1/accounts", token, registration(SeedData.accountId("ana"), true, VERSION)), 409, "conflict");
    }

    @Test
    void an_old_app_also_gets_426_on_common_routes() throws Exception {
        problem(get("/v1/accounts/me", token("ana"), "Mikraal-App", "android/0.1.0"), 426, "app-version-unsupported");
    }

    // --- My data ---

    @Test
    void each_account_sees_and_changes_only_its_own_data() throws Exception {
        JsonNode ana = read(get("/v1/accounts/me", token("ana")));
        assertThat(ana.path("email").asString()).isEqualTo("ana.campos@example.com");
        assertThat(ana.path("name").asString()).isEqualTo("Ana");
        long version = ana.path("version").asLong();

        String subject = UUID.randomUUID().toString();
        String token = newPerson(subject, true);
        submit("POST", "/v1/accounts", token, registration(Ids.newId(), true, VERSION));
        HttpResponse<String> r = submit("PATCH", "/v1/accounts/me", token,
                "{\"name\":\" Rosa \",\"surnames\":\"Prueba Inventada\",\"phone\":\"+34 600 000 000\",\"language\":\"ca-ES-valencia\"}");
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(read(r).path("name").asString()).isEqualTo("Rosa");
        assertThat(read(r).path("language").asString()).isEqualTo("ca-ES-valencia");
        assertThat(read(r).path("dataComplete").asBoolean()).isTrue();
        assertThat(read(r).path("version").asLong()).isEqualTo(2);

        // Ana's data has not changed.
        assertThat(read(get("/v1/accounts/me", token("ana"))).path("version").asLong()).isEqualTo(version);

        problem(submit("PATCH", "/v1/accounts/me", token, "{\"phone\":\"call me\"}"), 400, "invalid-request");
        problem(submit("PATCH", "/v1/accounts/me", token, "{\"language\":\"fr-FR\"}"), 400, "invalid-request");
        problem(submit("PATCH", "/v1/accounts/me", token, "{}"), 400, "invalid-request");
        problem(submit("PATCH", "/v1/accounts/me", token, "{\"name\":\"   \"}"), 400, "invalid-request");
    }

    @Test
    void account_data_is_visible_only_to_its_account_in_the_database() throws Exception {
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "access_app", "access_app")) {
            c.setAutoCommit(false);
            assertThat(count(c, null)).isZero();
            assertThat(count(c, SeedData.accountId("ana"))).isEqualTo(1);
            try (Statement s = c.createStatement()) {
                s.execute("select set_config('app.account_id', '" + SeedData.accountId("ana") + "', true)");
                try (ResultSet rs = s.executeQuery("select email from access.account_data")) {
                    rs.next();
                    assertThat(rs.getString(1)).isEqualTo("ana.campos@example.com");
                    assertThat(rs.next()).isFalse();
                }
                // Not even with the group set are other accounts' sessions visible.
                s.execute("select set_config('app.account_id', '', true), set_config('app.tenant_id', '" + SeedData.group("brezo") + "', true)");
                try (ResultSet rs = s.executeQuery("select count(*) from access.account_data")) {
                    rs.next();
                    assertThat(rs.getInt(1)).isZero();
                }
            }
            c.rollback();
        }
    }

    static int count(Connection c, UUID account) throws Exception {
        try (Statement s = c.createStatement()) {
            s.execute("select set_config('app.account_id', '" + (account == null ? "" : account) + "', true)");
            try (ResultSet rs = s.executeQuery("select count(*) from access.account_data")) {
                rs.next();
                return rs.getInt(1);
            }
        }
    }

    // --- Contexts and active group ---

    static Map<String, String> contexts(JsonNode n) {
        Map<String, String> r = new java.util.TreeMap<>();
        n.path("contexts").forEach(c -> r.put(c.path("groupName").asString(),
                (c.path("family").asBoolean() ? "family" : "") + (c.path("kraal").asBoolean() ? "+kraal" : "")));
        return r;
    }

    @Test
    void each_account_sees_its_contexts_and_none_from_other_groups() throws Exception {
        assertThat(contexts(read(get("/v1/accounts/me/contexts", token("ana")))))
                .containsExactly(Map.entry("Grupo Scout Brezo 214", "family"));
        assertThat(contexts(read(get("/v1/accounts/me/contexts", token("carmen")))))
                .containsExactly(Map.entry("Grupo Scout Brezo 214", "family"), Map.entry("Grupo Scout Drago 77", "+kraal"));
        assertThat(contexts(read(get("/v1/accounts/me/contexts", token("marta")))))
                .containsExactly(Map.entry("Grupo Scout Brezo 214", "+kraal"));
        // Sofía, 18, in the rover section: manages herself.
        assertThat(contexts(read(get("/v1/accounts/me/contexts", token("sofia")))))
                .containsExactly(Map.entry("Grupo Scout Brezo 214", "family"));
        assertThat(contexts(read(get("/v1/accounts/me/contexts", token("tomas")))))
                .containsExactly(Map.entry("Grupo Scout Drago 77", "+kraal"));
    }

    @Test
    void the_active_group_is_set_only_where_linked_and_a_group_in_the_request_does_not_change_it() throws Exception {
        String sid = sid();
        String ana = Tokens.of(SeedData.subject("ana"), sid);
        HttpResponse<String> r = submit("PUT", "/v1/session/context", ana, "{\"groupId\":\"" + SeedData.group("brezo") + "\"}");
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(read(r).path("activeGroupId").asString()).isEqualTo(SeedData.group("brezo").toString());

        problem(submit("PUT", "/v1/session/context", ana, "{\"groupId\":\"" + SeedData.group("drago") + "\"}"),
                403, "not-linked-to-group");
        problem(submit("PUT", "/v1/session/context", ana, "{\"groupId\":\"" + Ids.newId() + "\"}"), 403, "not-linked-to-group");
        problem(submit("PUT", "/v1/session/context", ana, "{}"), 400, "invalid-request");

        JsonNode after = read(get("/v1/accounts/me/contexts?groupId=" + SeedData.group("drago"), ana,
                "X-Group", SeedData.group("drago").toString()));
        assertThat(after.path("activeGroupId").asString()).isEqualTo(SeedData.group("brezo").toString());

        // Carmen switches between her two groups.
        String sidC = sid();
        String carmen = Tokens.of(SeedData.subject("carmen"), sidC);
        assertThat(read(submit("PUT", "/v1/session/context", carmen, "{\"groupId\":\"" + SeedData.group("drago") + "\"}"))
                .path("activeGroupId").asString()).isEqualTo(SeedData.group("drago").toString());
        assertThat(read(submit("PUT", "/v1/session/context", carmen, "{\"groupId\":\"" + SeedData.group("brezo") + "\"}"))
                .path("activeGroupId").asString()).isEqualTo(SeedData.group("brezo").toString());
    }

    // --- Closing sessions ---

    @Test
    void closing_all_sessions_invalidates_the_others_at_once_and_notifies_the_provider() throws Exception {
        String subject = UUID.randomUUID().toString();
        String mobile = Tokens.with(subject, sid(), Map.of("email", "two.devices@example.com", "email_verified", true));
        String tablet = Tokens.with(subject, sid(), Map.of("email", "two.devices@example.com", "email_verified", true));
        submit("POST", "/v1/accounts", mobile, registration(Ids.newId(), true, VERSION));
        assertThat(get("/v1/accounts/me", tablet).statusCode()).isEqualTo(200);

        assertThat(submit("DELETE", "/v1/accounts/me/sessions", mobile, null).statusCode()).isEqualTo(204);
        assertThat(provider.closed).contains(subject);
        problem(get("/v1/accounts/me", tablet), 401, "session-closed");
        problem(get("/v1/accounts/me", mobile), 401, "session-closed");

        // After signing in again (new session) everything works normally.
        String newOne = Tokens.with(subject, sid(), Map.of("email", "two.devices@example.com", "email_verified", true));
        assertThat(get("/v1/accounts/me", newOne).statusCode()).isEqualTo(200);
        // Other accounts' sessions stay open.
        assertThat(get("/v1/accounts/me", token("javier")).statusCode()).isEqualTo(200);
    }

    @Test
    void if_the_provider_fails_backend_sessions_are_closed_anyway() throws Exception {
        String subject = UUID.randomUUID().toString();
        String a = Tokens.with(subject, sid(), Map.of("email", "provider.down@example.com", "email_verified", true));
        submit("POST", "/v1/accounts", a, registration(Ids.newId(), true, VERSION));
        provider.fail = true;
        try {
            problem(submit("DELETE", "/v1/accounts/me/sessions", a, null), 503, "unavailable");
        } finally {
            provider.fail = false;
        }
        problem(get("/v1/accounts/me", a), 401, "session-closed");
    }

    // --- Second factor ---

    @Test
    void the_kraal_web_requires_the_second_factor_also_when_calling_the_api() throws Exception {
        problem(get("/v1/kraal/does-not-exist", Tokens.of(SeedData.subject("marta"), sid())), 403, "second-factor-required");
        problem(get("/v1/kraal/does-not-exist", Tokens.with(SeedData.subject("marta"), sid(), Map.of("amr", List.of("pwd")))),
                403, "second-factor-required");
        problem(get("/v1/kraal/does-not-exist", Tokens.of(SeedData.subject("ana"), sid())), 403, "second-factor-required");
        problem(get("/v1/kraal/does-not-exist", Tokens.withSecondFactor(SeedData.subject("marta"), sid())), 404, "not-found");

        JsonNode without = read(get("/v1/accounts/me/contexts", Tokens.of(SeedData.subject("marta"), sid())));
        assertThat(without.path("secondFactorActive").asBoolean()).isFalse();
        JsonNode with = read(get("/v1/accounts/me/contexts", Tokens.withSecondFactor(SeedData.subject("marta"), sid())));
        assertThat(with.path("secondFactorActive").asBoolean()).isTrue();
        // The family app does not require it.
        problem(get("/v1/family/does-not-exist", Tokens.of(SeedData.subject("carmen"), sid()), "Mikraal-App", "android/1.0.0"),
                404, "not-found");
    }
}
