package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The seed and the local Keycloak realm must describe the same accounts; if they drift apart, Bruno gets
 * tokens for accounts the backend does not know. And everything is synthetic: @example.com emails and passwords from variables.
 */
class SeedAndKeycloakTest {

    static final Path ROOT = Path.of(System.getProperty("mikraal.root"));

    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> seedAccounts() throws Exception {
        Map<String, Object> seed = new Yaml().load(Files.readString(ROOT.resolve("infra/local/seed/seed.yaml")));
        return (List<Map<String, Object>>) seed.get("accounts");
    }

    /** Users that are people (without the clients' service accounts). */
    static java.util.List<JsonNode> people() throws Exception {
        java.util.List<JsonNode> r = new java.util.ArrayList<>();
        realm().get("users").forEach(u -> {
            if (!u.has("serviceAccountClientId")) {
                r.add(u);
            }
        });
        return r;
    }

    static JsonNode realm() throws Exception {
        return JsonMapper.builder().build().readTree(Files.readString(ROOT.resolve("infra/local/keycloak/mikraal-realm.json")));
    }

    @Test
    void every_seed_account_is_a_realm_user_with_the_same_id_and_email() throws Exception {
        Set<String> seed = seedAccounts().stream()
                .map(c -> c.get("idp_subject") + " " + c.get("email")).collect(Collectors.toCollection(TreeSet::new));
        Set<String> realm = new TreeSet<>();
        people().forEach(u -> realm.add(u.get("id").asString() + " " + u.get("email").asString()));
        assertThat(realm).isEqualTo(seed);
    }

    @Test
    void accounts_with_second_factor_have_otp_and_the_rest_do_not() throws Exception {
        Map<String, Boolean> secondFactor = seedAccounts().stream()
                .collect(Collectors.toMap(c -> (String) c.get("email"), c -> (Boolean) c.get("second_factor")));
        people().forEach(u -> {
            boolean otp = false;
            for (JsonNode c : u.get("credentials")) {
                otp |= c.get("type").asString().equals("otp");
            }
            assertThat(otp).as(u.get("email").asString()).isEqualTo(secondFactor.get(u.get("email").asString()));
        });
    }

    @Test
    void only_example_emails_and_no_secret_written_in_the_realm() throws Exception {
        String text = Files.readString(ROOT.resolve("infra/local/keycloak/mikraal-realm.json"));
        Pattern email = Pattern.compile("[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+)");
        email.matcher(text).results().forEach(m -> assertThat(m.group(1)).isEqualTo("example.com"));
        people().forEach(u -> u.get("credentials").forEach(c -> {
            String value = c.has("value") ? c.get("value").asString() : c.get("secretData").asString();
            assertThat(value).as("credential of " + u.get("email").asString()).contains("${SEED_");
        }));
        String seed = Files.readString(ROOT.resolve("infra/local/seed/seed.yaml"));
        email.matcher(seed).results().forEach(m -> assertThat(m.group(1)).isEqualTo("example.com"));
    }

    @Test
    void the_local_provider_limits_attempts_requires_email_verification_and_the_backend_only_manages_users() throws Exception {
        JsonNode r = realm();
        // Sign-in attempt limit (package 02).
        assertThat(r.get("bruteForceProtected").asBoolean()).isTrue();
        assertThat(r.get("failureFactor").asInt()).isBetween(1, 10);
        assertThat(r.get("verifyEmail").asBoolean()).isTrue();
        // The token says whether the second factor was used (amr), in the clients people sign in with.
        for (JsonNode c : r.get("clients")) {
            String id = c.get("clientId").asString();
            if (id.equals("mikraal-app") || id.equals("mikraal-kraal") || id.equals("bruno")) {
                boolean amr = false;
                for (JsonNode m : c.get("protocolMappers")) {
                    amr |= m.get("protocolMapper").asString().equals("oidc-amr-mapper");
                }
                assertThat(amr).as(id).isTrue();
            }
            if (id.equals("mikraal-backend")) {
                assertThat(c.get("secret").asString()).isEqualTo("${KEYCLOAK_BACKEND_SECRET}");
                assertThat(c.get("directAccessGrantsEnabled").asBoolean()).isFalse();
                assertThat(c.get("standardFlowEnabled").asBoolean()).isFalse();
                // Without this scope the token lacks the admin API audience and closing sessions gives 401.
                assertThat(c.get("defaultClientScopes").toString()).contains("\"kc-admin-api\"");
            }
        }
        // The amr mapper only emits what the authenticators declare: password "pwd" and OTP "otp", in both flows.
        java.util.Map<String, String> references = new java.util.HashMap<>();
        for (JsonNode cfg : r.get("authenticatorConfig")) {
            references.put(cfg.get("alias").asString(), cfg.get("config").get("default.reference.value").asString());
        }
        java.util.Map<String, JsonNode> flows = new java.util.HashMap<>();
        for (JsonNode f : r.get("authenticationFlows")) flows.put(f.get("alias").asString(), f);
        for (String flow : java.util.List.of(r.get("browserFlow").asString(), r.get("directGrantFlow").asString())) {
            java.util.Set<String> issued = new java.util.HashSet<>();
            java.util.Deque<JsonNode> pending = new java.util.ArrayDeque<>(java.util.List.of(flows.get(flow)));
            while (!pending.isEmpty()) {
                for (JsonNode e : pending.pop().get("authenticationExecutions")) {
                    if (e.get("authenticatorFlow").asBoolean()) pending.push(flows.get(e.get("flowAlias").asString()));
                    else if (e.has("authenticatorConfig")) issued.add(references.get(e.get("authenticatorConfig").asString()));
                }
            }
            assertThat(issued).as(flow).containsExactlyInAnyOrder("pwd", "otp");
        }
        for (JsonNode u : r.get("users")) {
            if (u.has("serviceAccountClientId")) {
                assertThat(u.get("clientRoles").toString()).isEqualTo("{\"realm-management\":[\"manage-users\"]}");
                assertThat(u.has("realmRoles")).isFalse();
            }
        }
    }

    @Test
    void each_web_only_signs_in_with_a_code_with_pkce_through_the_backend_and_goes_back_to_one_address() throws Exception {
        onlyThroughTheBackend("mikraal-app", "KEYCLOAK_APP_SECRET", "http://localhost:3000");
        onlyThroughTheBackend("mikraal-kraal", "KEYCLOAK_KRAAL_SECRET", "http://localhost:3001");
    }

    static void onlyThroughTheBackend(String client, String secret, String origin) throws Exception {
        JsonNode r = realm();
        JsonNode app = null;
        for (JsonNode c : r.get("clients")) {
            if (c.get("clientId").asString().equals(client)) {
                app = c;
            }
        }
        assertThat(app).isNotNull();
        assertThat(app.get("publicClient").asBoolean()).isFalse();
        assertThat(app.get("secret").asString()).isEqualTo("${" + secret + "}");
        assertThat(app.get("standardFlowEnabled").asBoolean()).isTrue();
        assertThat(app.get("directAccessGrantsEnabled").asBoolean()).isFalse();
        assertThat(app.path("implicitFlowEnabled").asBoolean(false)).isFalse();
        assertThat(app.get("attributes").get("pkce.code.challenge.method").asString()).isEqualTo("S256");
        // Exact, without wildcards, and no browser calls the provider's token endpoint.
        assertThat(app.get("redirectUris").toString()).isEqualTo("[\"" + origin + "/v1/session/callback\"]");
        assertThat(app.get("webOrigins")).isEmpty();
        // A refresh token is used once: whoever copies one closes the session instead of keeping it.
        assertThat(r.get("revokeRefreshToken").asBoolean()).isTrue();
        assertThat(r.get("refreshTokenMaxReuse").asInt()).isZero();
        assertThat(r.get("passwordPolicy").asString()).isEqualTo("length(12)");
        // One day more than a family's session (S192): the backend ends it, and the provider must not do it before.
        assertThat(r.get("ssoSessionIdleTimeout").asLong()).isEqualTo(Duration.ofDays(31).toSeconds());
        assertThat(r.get("ssoSessionMaxLifespan").asLong()).isEqualTo(Duration.ofDays(31).toSeconds());
    }

    @Test
    @SuppressWarnings("unchecked")
    void the_provider_remembers_for_longer_than_any_web_so_that_the_backend_decides() throws Exception {
        Map<String, Object> config = (Map<String, Object>) ((Map<String, Object>) new Yaml().load(
                Files.readString(ROOT.resolve("backend/app/src/main/resources/application.yaml")))).get("mikraal");
        Map<String, Object> webs = (Map<String, Object>) config.get("web-session");
        for (String web : List.of("family", "kraal")) {
            Map<String, Object> w = (Map<String, Object>) webs.get(web);
            assertThat(realm().get("ssoSessionIdleTimeout").asInt()).as(web).isGreaterThan((Integer) w.get("idle-minutes") * 60);
            assertThat(realm().get("ssoSessionMaxLifespan").asInt()).as(web).isGreaterThan((Integer) w.get("max-hours") * 3600);
        }
        // The second factor counts in the token for as long as a session of the kraal web lasts.
        int kraal = (Integer) ((Map<String, Object>) webs.get("kraal")).get("max-hours") * 3600;
        for (JsonNode c : realm().get("authenticatorConfig")) {
            assertThat(Integer.parseInt(c.get("config").get("default.reference.maxAge").asString())).isGreaterThanOrEqualTo(kraal);
        }
    }
}
