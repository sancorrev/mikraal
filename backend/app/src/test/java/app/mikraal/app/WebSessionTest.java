package app.mikraal.app;

import static app.mikraal.app.testing.LocalKeycloak.FAMILY;
import static app.mikraal.app.testing.LocalKeycloak.KRAAL;
import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.access.api.IdentityProvider;
import app.mikraal.access.api.WebSessions;
import app.mikraal.app.testing.Browser;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.LocalKeycloak;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.TestSetup;
import app.mikraal.platform.clock.AdjustableClock;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.TestDatabase;
import java.net.http.HttpResponse;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 02, D8: signing in from a browser with a real Keycloak (the local environment's realm), the session in a cookie
 * and the tokens on the server; and how long it lasts in each web (S192).
 */
@ExtendWith(OutputCaptureExtension.class)
@TestPropertySource(properties = {
    "mikraal.test.keycloak=true",
    "mikraal.web-session.webs=family,kraal",
    "mikraal.web-session.family.origin=" + FAMILY,
    "mikraal.web-session.family.client-secret=" + LocalKeycloak.APP_SECRET,
    "mikraal.web-session.kraal.origin=" + KRAAL,
    "mikraal.web-session.kraal.client-secret=" + LocalKeycloak.KRAAL_SECRET,
    "mikraal.idp.keycloak.secret=" + LocalKeycloak.BACKEND_SECRET
})
class WebSessionTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final String COOKIE = "__Host-mikraal-family";
    static final String ANA = "ana.campos@example.com";
    static final String JAVIER = "javier.herrero@example.com";
    static final String MARTA = "marta.gil@example.com";
    static final String CARMEN = "carmen.vidal@example.com";
    static final String LANDING = FAMILY + "/entrando";

    @DynamicPropertySource
    static void keycloak(DynamicPropertyRegistry r) {
        r.add("mikraal.security.issuer", LocalKeycloak::issuer);
        r.add("mikraal.security.jwks", () -> LocalKeycloak.oidc("certs"));
        r.add("mikraal.idp.keycloak.url", LocalKeycloak::url);
        r.add("mikraal.web-session.authorization-url", () -> LocalKeycloak.oidc("auth"));
        r.add("mikraal.web-session.token-url", () -> LocalKeycloak.throughProxy("token"));
        r.add("mikraal.web-session.revocation-url", () -> LocalKeycloak.throughProxy("revoke"));
    }

    @Autowired
    Clock clock;
    @Autowired
    WebSessions sessions;
    @Autowired
    TestSetup.FakeProvider provider;
    @Autowired
    @Qualifier("identityProvider")
    IdentityProvider keycloak;

    @BeforeEach
    void realProvider() {
        provider.real = keycloak;
    }

    @AfterEach
    void asBefore() {
        ((AdjustableClock) clock).reset();
        LocalKeycloak.fail = false;
        LocalKeycloak.delayMs = 0;
    }

    void later(Duration d) {
        ((AdjustableClock) clock).set(clock.instant().plus(d));
    }

    static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    Browser browser() {
        return new Browser(FAMILY, port);
    }

    static String start(Browser b, String intent, String returnTo) throws Exception {
        HttpResponse<String> r = b.call("POST", "/v1/session/sign-in",
                "{\"intent\":\"" + intent + "\"" + (returnTo == null ? "" : ",\"returnTo\":" + JSON.writeValueAsString(returnTo)) + "}");
        assertThat(r.statusCode()).isEqualTo(200);
        return read(r).path("authorizationUrl").asString();
    }

    static Map<String, String> credentials(String email) {
        return Map.of("username", email, "password", LocalKeycloak.PASSWORD);
    }

    static Browser signIn(Browser b, String email) throws Exception {
        b.submit(b.navigate(start(b, "sign-in", null)), credentials(email));
        assertThat(b.last()).isEqualTo(LANDING);
        assertThat(stage(b)).isEqualTo("signed-in");
        return b;
    }

    /** With password and second factor, both asked for now. */
    static Browser signInWithCode(Browser b, String email) throws Exception {
        HttpResponse<String> password = b.navigate(start(b, "sign-in", null));
        assertThat(password.body()).contains("name=\"password\"");
        HttpResponse<String> code = b.submit(password, credentials(email));
        assertThat(code.body()).contains("name=\"otp\"");
        b.submit(code, Map.of("otp", Browser.totp(LocalKeycloak.TOTP_SECRET)));
        assertThat(stage(b)).isEqualTo("signed-in");
        return b;
    }

    static JsonNode state(Browser b) throws Exception {
        HttpResponse<String> r = b.call("GET", "/v1/session", null);
        assertThat(r.statusCode()).isEqualTo(200);
        return read(r);
    }

    static String stage(Browser b) throws Exception {
        return state(b).path("stage").asString();
    }

    // --- Signing up and in ---

    @Test
    void a_new_person_signs_up_verifies_the_email_and_gets_to_their_details_and_then_to_their_group() throws Exception {
        Browser b = browser();
        assertThat(stage(b)).isEqualTo("anonymous");
        String group = "/grupos/" + SeedData.group("brezo");
        String email = "new-" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        String url = start(b, "sign-up", group);
        assertThat(Browser.query(url)).containsEntry("response_type", "code").containsEntry("code_challenge_method", "S256")
                .containsEntry("redirect_uri", FAMILY + "/v1/session/callback").containsEntry("prompt", "create")
                .containsKeys("state", "nonce", "code_challenge").doesNotContainKeys("client_secret", "code_verifier");

        // Only the email: the name is asked for in "Your details", and the password once the email is verified, so nobody can
        // leave an account of somebody else's email waiting with a password of their own.
        HttpResponse<String> form = b.navigate(url);
        assertThat(form.body()).contains("name=\"email\"").doesNotContain("name=\"password\"")
                .doesNotContain("name=\"firstName\"").doesNotContain("name=\"username\"");
        b.submit(form, Map.of("email", email));
        assertThat(stage(b)).isEqualTo("anonymous");

        HttpResponse<String> password = b.navigate(verificationLink(email));
        assertThat(password.body()).contains("name=\"password-new\"");
        b.submit(password, Map.of("password-new", "a-made-up-password", "password-confirm", "a-made-up-password"));
        assertThat(b.last()).isEqualTo(LANDING);
        assertThat(state(b).path("stage").asString()).isEqualTo("signup");
        assertThat(state(b).has("returnTo")).isFalse();
        problem(b.call("GET", "/v1/accounts/me", null), 404, "signup-pending");

        assertThat(b.call("POST", "/v1/accounts", "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}")
                .statusCode()).isEqualTo(201);
        JsonNode details = state(b);
        assertThat(details.path("stage").asString()).isEqualTo("details");
        assertThat(details.path("account").path("email").asString()).isEqualTo(email);
        assertThat(b.call("PATCH", "/v1/accounts/me", "{\"name\":\"Nora\",\"surnames\":\"Prueba Inventada\"}").statusCode()).isEqualTo(200);

        // Where they were going, told once.
        assertThat(state(b).path("returnTo").asString()).isEqualTo(group);
        JsonNode done = state(b);
        assertThat(done.path("stage").asString()).isEqualTo("signed-in");
        assertThat(done.has("returnTo")).isFalse();
        assertThat(b.call("GET", "/v1/family/groups?text=brezo", null).statusCode()).isEqualTo(200);
    }

    static String verificationLink(String email) throws Exception {
        java.net.http.HttpClient http = java.net.http.HttpClient.newHttpClient();
        for (int i = 0; i < 50; i++) {
            JsonNode found = JSON.readTree(http.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(
                    LocalKeycloak.mailbox() + "/api/v1/search?query=to:%22" + email + "%22")).build(),
                    HttpResponse.BodyHandlers.ofString()).body()).path("messages");
            if (!found.isEmpty()) {
                String text = JSON.readTree(http.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(
                        LocalKeycloak.mailbox() + "/api/v1/message/" + found.get(0).path("ID").asString())).build(),
                        HttpResponse.BodyHandlers.ofString()).body()).path("Text").asString();
                java.util.regex.Matcher m = java.util.regex.Pattern.compile("https?://\\S+action-token\\S+").matcher(text);
                assertThat(m.find()).isTrue();
                return m.group();
            }
            Thread.sleep(100);
        }
        throw new AssertionError("No verification email");
    }

    @Test
    void if_the_app_is_closed_halfway_where_the_person_was_going_is_kept() throws Exception {
        Browser b = browser();
        start(b, "sign-up", "/grupos/" + SeedData.group("brezo"));
        // Opened again another day: a new attempt, without saying where to.
        b.submit(b.navigate(start(b, "sign-in", null)), credentials(ANA));
        assertThat(state(b).path("returnTo").asString()).isEqualTo("/grupos/" + SeedData.group("brezo"));
    }

    /** Its code is Base64 for addresses: capitals, and hyphens or underscores anywhere. */
    @Test
    void the_link_of_a_group_is_kept_whatever_its_code() throws Exception {
        for (String code : List.of("Abc_DEF-ghiJKL012345xy", "-Abc_DEFghiJKL0123456_", "__--AAAAAAAAAAAAAAAA--")) {
            Browser b = browser();
            b.submit(b.navigate(start(b, "sign-in", "/enlaces/" + code)), credentials(ANA));
            assertThat(state(b).path("returnTo").asString()).isEqualTo("/enlaces/" + code);
        }
    }

    @Test
    void the_browser_only_gets_an_opaque_identifier_that_changes_when_signing_in() throws Exception {
        Browser b = signIn(browser(), ANA);
        String first = b.cookies().get(COOKIE);
        assertThat(first).matches("[A-Za-z0-9_-]{43}");
        assertThat(b.setCookies).isNotEmpty().allSatisfy(c -> assertThat(c).startsWith("__Host-mikraal-family")
                .contains("; Path=/").contains("; Secure").contains("; HttpOnly").contains("; SameSite=Lax").doesNotContain("Domain"));

        // Signing in again, with the provider's session still open: another identifier, and the previous one is worth nothing.
        Browser copy = browser();
        copy.cookies().put(COOKIE, first);
        assertThat(b.navigate(start(b, "sign-in", null)).statusCode()).isEqualTo(302);
        assertThat(b.cookies().get(COOKIE)).isNotEqualTo(first);
        assertThat(stage(b)).isEqualTo("signed-in");
        problem(copy.call("GET", "/v1/accounts/me", null), 401, "session-closed");

        // An identifier put there beforehand is never the one that is opened.
        Browser fixed = browser();
        String planted = "A".repeat(43);
        fixed.cookies().put(COOKIE, planted);
        signIn(fixed, ANA);
        assertThat(fixed.cookies().get(COOKIE)).isNotEqualTo(planted);
    }

    @Test
    void the_way_back_is_only_ever_a_path_of_the_web() throws Exception {
        for (String bad : List.of("https://evil.example", "//evil.example", "/\\evil.example", "/a//b", "/a?x=https://evil.example",
                "/a#b", "javascript:alert(1)", "/v1/accounts/me", "/a\r\nSet-Cookie: x=y", "/" + "a".repeat(300), "", "/%2F%2Fevil.example")) {
            Browser b = browser();
            start(b, "sign-in", bad);
            assertThat(b.cookies()).as(bad).doesNotContainKey(COOKIE + "-return");
        }
        // Nor one written by hand in the cookie.
        Browser b = signIn(browser(), ANA);
        b.cookies().put(COOKIE + "-return", "//evil.example");
        assertThat(state(b).has("returnTo")).isFalse();
    }

    // --- What does not match ---

    void rejected(Browser b, String callback) throws Exception {
        HttpResponse<String> r = b.open(callback);
        assertThat(r.statusCode()).isEqualTo(302);
        assertThat(r.headers().firstValue("Location")).hasValue(LANDING + "?error=sign-in-failed");
        assertThat(b.cookies()).doesNotContainKey(COOKIE);
        assertThat(stage(b)).isEqualTo("anonymous");
    }

    /** Signs in at the provider and stops at the way back. */
    static String callback(Browser b, String authorizationUrl) throws Exception {
        return b.submitAndStop(b.navigate(authorizationUrl), credentials(ANA));
    }

    @Test
    void a_state_that_is_not_this_browsers_opens_nothing_and_does_not_spoil_the_good_one() throws Exception {
        Browser b = browser();
        String good = callback(b, start(b, "sign-in", null));
        String state = Browser.query(good).get("state");
        rejected(b, good.replace(state, "B".repeat(43)));
        rejected(b, good.replace("state=" + state, "x=y"));

        // Somebody else's way back, opened in a browser that did not start it (or started another).
        rejected(browser(), good);
        Browser victim = browser();
        start(victim, "sign-in", null);
        rejected(victim, good);

        b.open(good);
        assertThat(stage(b)).isEqualTo("signed-in");
    }

    @Test
    void a_nonce_or_a_code_verifier_that_do_not_match_open_nothing() throws Exception {
        Browser b = browser();
        String url = start(b, "sign-in", null);
        rejected(b, callback(b, url.replace(Browser.query(url).get("nonce"), "C".repeat(43))));

        b = browser();
        url = start(b, "sign-in", null);
        rejected(b, callback(b, url.replace(Browser.query(url).get("code_challenge"), "D".repeat(43))));

        b = browser();
        String good = callback(b, start(b, "sign-in", null));
        rejected(b, good.replaceAll("iss=[^&]+", "iss=https%3A%2F%2Fevil.example"));
    }

    @Test
    void a_code_works_once_and_an_attempt_too() throws Exception {
        Browser b = browser();
        String good = callback(b, start(b, "sign-in", null));
        String attempt = b.cookies().get(COOKIE + "-attempt");
        b.open(good);
        assertThat(stage(b)).isEqualTo("signed-in");

        Browser again = browser();
        again.cookies().put(COOKIE + "-attempt", attempt);
        rejected(again, good);

        // The used code with a new attempt of its own.
        Browser other = browser();
        String url = start(other, "sign-in", null);
        rejected(other, good.replace(Browser.query(good).get("state"), Browser.query(url).get("state")));
    }

    @Test
    void an_attempt_expires_and_a_cancelled_one_opens_nothing() throws Exception {
        Browser b = browser();
        String good = callback(b, start(b, "sign-in", null));
        later(Duration.ofMinutes(61));
        rejected(b, good);
        ((AdjustableClock) clock).reset();

        Browser c = browser();
        String state = Browser.query(start(c, "sign-in", null)).get("state");
        rejected(c, FAMILY + "/v1/session/callback?error=access_denied&error_description=x&state=" + state);
        rejected(browser(), FAMILY + "/v1/session/callback");
    }

    // --- Other sites and mixed credentials ---

    @Test
    void with_the_cookie_only_its_own_web_can_change_something() throws Exception {
        Browser b = signIn(browser(), ANA);
        String change = "{\"phone\":\"600 000 001\"}";
        for (String origin : new String[] {null, "null", "https://evil.example", KRAAL, FAMILY + ".evil.example", "http://localhost:30000"}) {
            problem(b.callFrom(origin, "PATCH", "/v1/accounts/me", change), 403, "cross-site-request");
            problem(b.callFrom(origin, "DELETE", "/v1/session", null), 403, "cross-site-request");
            problem(b.callFrom(origin, "DELETE", "/v1/accounts/me/sessions", null), 403, "cross-site-request");
            problem(b.callFrom(origin, "POST", "/v1/family/enrollments", "{}"), 403, "cross-site-request");
            if (!KRAAL.equals(origin)) {
                problem(browser().callFrom(origin, "POST", "/v1/session/sign-in", "{\"intent\":\"sign-in\"}"), 403, "cross-site-request");
            }
        }
        assertThat(b.call("PATCH", "/v1/accounts/me", change).statusCode()).isEqualTo(200);
    }

    @Test
    void a_cookie_and_a_token_at_once_are_rejected_and_a_token_alone_works_as_always() throws Exception {
        Browser ana = signIn(browser(), ANA);
        String token = JSON.readTree(LocalKeycloak.ANSWERS.getLast()).path("access_token").asString();
        problem(ana.call("GET", "/v1/accounts/me", null, "Authorization", "Bearer " + token), 400, "invalid-request");
        problem(ana.call("GET", "/v1/accounts/me", null, "Authorization", "Bearer made-up"), 400, "invalid-request");
        // Without the cookie: no Origin needed.
        assertThat(submit("PATCH", "/v1/accounts/me", token, "{\"phone\":\"600 000 002\"}").statusCode()).isEqualTo(200);
    }

    // --- Cookies that are no longer good ---

    @Test
    void a_made_up_an_expired_and_a_closed_cookie_say_so_and_do_not_break_what_needs_no_session() throws Exception {
        for (String madeUp : List.of("E".repeat(43), "short", "x".repeat(4000))) {
            Browser b = browser();
            b.cookies().put(COOKIE, madeUp);
            problem(b.call("GET", "/v1/accounts/me", null), 401, "session-closed");
            problem(b.call("GET", "/v1/family/groups?text=brezo", null), 401, "session-closed");
            assertThat(b.call("GET", "/v1/terms/current", null).statusCode()).isEqualTo(200);
        }
        problem(browser().call("GET", "/v1/accounts/me", null), 401, "unauthenticated");

        // The families' lasts 30 days.
        Browser expired = signIn(browser(), ANA);
        later(Duration.ofDays(30).plusSeconds(1));
        problem(expired.call("GET", "/v1/accounts/me", null), 401, "session-closed");
        JsonNode s = state(expired);
        assertThat(s.path("stage").asString()).isEqualTo("anonymous");
        assertThat(s.path("ended").asBoolean()).isTrue();
        assertThat(expired.cookies()).doesNotContainKey(COOKIE);
        assertThat(state(expired).has("ended")).isFalse();
    }

    @Test
    void a_family_stays_in_for_thirty_days_and_not_one_more_however_much_it_is_used() throws Exception {
        Browser b = browser();
        List<String> cookie = signIn(b, ANA).cookies().containsKey(COOKIE) ? List.of(b.cookies().get(COOKIE)) : List.of();
        // Weeks without opening the app.
        later(Duration.ofDays(20));
        assertThat(b.call("GET", "/v1/accounts/me", null).statusCode()).isEqualTo(200);
        later(Duration.ofDays(9));
        assertThat(b.call("GET", "/v1/accounts/me", null).statusCode()).isEqualTo(200);
        // The same session all along, and using it does not make it longer.
        assertThat(cookie).containsExactly(b.cookies().get(COOKIE));
        later(Duration.ofDays(1).plusMinutes(1));
        problem(b.call("GET", "/v1/accounts/me", null), 401, "session-closed");
    }

    @Test
    void closing_this_session_ends_it_here_and_at_the_provider() throws Exception {
        Browser b = signIn(browser(), ANA);
        Browser copy = browser();
        copy.cookies().put(COOKIE, b.cookies().get(COOKIE));
        String token = JSON.readTree(LocalKeycloak.ANSWERS.getLast()).path("access_token").asString();
        assertThat(b.call("DELETE", "/v1/session", null).statusCode()).isEqualTo(204);
        assertThat(b.cookies()).isEmpty();
        problem(copy.call("GET", "/v1/accounts/me", null), 401, "session-closed");
        problem(get("/v1/accounts/me", token), 401, "session-closed");
        // The provider asks for the password again.
        assertThat(b.navigate(start(b, "sign-in", null)).body()).contains("name=\"password\"");
        // Without a session there is nothing to close.
        assertThat(browser().call("DELETE", "/v1/session", null).statusCode()).isEqualTo(204);
    }

    @Test
    void if_the_provider_does_not_answer_the_session_is_closed_here_and_can_be_finished_later() throws Exception {
        Browser b = signIn(browser(), ANA);
        LocalKeycloak.fail = true;
        problem(b.call("DELETE", "/v1/session", null), 503, "unavailable");
        problem(b.call("GET", "/v1/accounts/me", null), 401, "session-closed");
        LocalKeycloak.fail = false;
        assertThat(b.call("DELETE", "/v1/session", null).statusCode()).isEqualTo(204);
        assertThat(b.navigate(start(b, "sign-in", null)).body()).contains("name=\"password\"");
    }

    @Test
    void closing_all_sessions_closes_the_other_browsers_too() throws Exception {
        Browser phone = signIn(browser(), JAVIER);
        Browser tablet = signIn(browser(), JAVIER);
        Browser ana = signIn(browser(), ANA);
        assertThat(phone.call("DELETE", "/v1/accounts/me/sessions", null).statusCode()).isEqualTo(204);
        problem(tablet.call("GET", "/v1/accounts/me", null), 401, "session-closed");
        assertThat(state(tablet).path("ended").asBoolean()).isTrue();
        problem(phone.call("GET", "/v1/accounts/me", null), 401, "session-closed");
        assertThat(count("web_session where idp_subject = '" + SeedData.subject("javier") + "'")).isZero();
        assertThat(stage(ana)).isEqualTo("signed-in");
        assertThat(phone.navigate(start(phone, "sign-in", null)).body()).contains("name=\"password\"");
    }

    @Test
    void if_closing_all_did_not_reach_the_provider_the_next_sign_in_ends_its_session_instead_of_getting_stuck() throws Exception {
        Browser b = signIn(browser(), JAVIER);
        provider.fail = true;
        try {
            problem(b.call("DELETE", "/v1/accounts/me/sessions", null), 503, "unavailable");
        } finally {
            provider.fail = false;
        }
        b.navigate(start(b, "sign-in", null));
        assertThat(b.last()).isEqualTo(LANDING + "?error=sign-in-failed");
        signIn(b, JAVIER);
    }

    // --- Renewing ---

    @Test
    void many_requests_at_once_with_the_token_expired_renew_it_once_and_none_loses_the_session() throws Exception {
        Browser b = signIn(browser(), ANA);
        for (int round = 0; round < 3; round++) {
            later(Duration.ofMinutes(6));
            long before = LocalKeycloak.renewals();
            LocalKeycloak.delayMs = 300;
            assertThat(atOnce(16, () -> b.call("GET", "/v1/accounts/me", null).statusCode())).containsOnly(200);
            LocalKeycloak.delayMs = 0;
            assertThat(LocalKeycloak.renewals() - before).isEqualTo(1);
        }
        assertThat(stage(b)).isEqualTo("signed-in");
    }

    @Test
    void closing_while_it_is_being_renewed_leaves_nothing_open() throws Exception {
        Browser b = signIn(browser(), ANA);
        later(Duration.ofMinutes(6));
        LocalKeycloak.delayMs = 700;
        ExecutorService e = Executors.newSingleThreadExecutor();
        try {
            Future<Integer> renewing = e.submit(() -> b.call("GET", "/v1/accounts/me", null).statusCode());
            Thread.sleep(250);
            sessions.close("family", b.cookies().get(COOKIE));
            assertThat(renewing.get()).isEqualTo(401);
        } finally {
            e.shutdownNow();
            LocalKeycloak.delayMs = 0;
        }
        assertThat(b.navigate(start(b, "sign-in", null)).body()).contains("name=\"password\"");
    }

    @Test
    void if_the_provider_does_not_answer_when_renewing_the_session_is_not_lost() throws Exception {
        Browser b = signIn(browser(), ANA);
        LocalKeycloak.fail = true;
        // Almost expired: the token still works.
        later(Duration.ofSeconds(280));
        assertThat(b.call("GET", "/v1/accounts/me", null).statusCode()).isEqualTo(200);
        later(Duration.ofSeconds(60));
        problem(b.call("GET", "/v1/accounts/me", null), 503, "unavailable");
        problem(b.call("GET", "/v1/session", null), 503, "unavailable");
        assertThat(b.call("GET", "/v1/terms/current", null).statusCode()).isEqualTo(200);
        LocalKeycloak.fail = false;
        assertThat(b.call("GET", "/v1/accounts/me", null).statusCode()).isEqualTo(200);
    }

    static <T> List<T> atOnce(int n, Callable<T> what) throws Exception {
        ExecutorService e = Executors.newFixedThreadPool(n);
        try {
            List<T> r = new ArrayList<>();
            for (Future<T> f : e.invokeAll(java.util.Collections.nCopies(n, what))) {
                r.add(f.get());
            }
            return r;
        } finally {
            e.shutdownNow();
        }
    }

    // --- Each one theirs ---

    @Test
    void each_session_is_its_accounts_and_its_group_is_only_one_it_is_in() throws Exception {
        Browser ana = signIn(browser(), ANA);
        Browser ivan = signIn(browser(), "ivan.hernandez@example.com");
        assertThat(state(ana).path("account").path("email").asString()).isEqualTo(ANA);
        assertThat(state(ivan).path("account").path("email").asString()).isEqualTo("ivan.hernandez@example.com");

        assertThat(ana.call("PUT", "/v1/session/context", "{\"groupId\":\"" + SeedData.group("brezo") + "\"}").statusCode()).isEqualTo(200);
        problem(ana.call("PUT", "/v1/session/context", "{\"groupId\":\"" + SeedData.group("drago") + "\"}"), 403, "not-linked-to-group");
        assertThat(ivan.call("PUT", "/v1/session/context", "{\"groupId\":\"" + SeedData.group("drago") + "\"}").statusCode()).isEqualTo(200);
        UUID lucia = SeedData.person("brezo", "lucia");
        assertThat(ana.call("GET", "/v1/family/children", null).body()).contains(lucia.toString());
        assertThat(ivan.call("GET", "/v1/family/children", null).body()).doesNotContain(lucia.toString());
        problem(ivan.call("GET", "/v1/family/children/" + lucia, null), 404, "not-found");
    }

    @Test
    void without_second_factor_nobody_gets_to_the_kraal_with_a_cookie_either() throws Exception {
        // Pablo has a position and here has no second factor.
        Browser pablo = new Browser(KRAAL, port);
        pablo.submit(pablo.navigate(start(pablo, "sign-in", null)), credentials("pablo.ruiz@example.com"));
        assertThat(pablo.last()).isEqualTo(KRAAL + "/entrando");
        problem(pablo.call("GET", "/v1/kraal/summary", null), 403, "second-factor-required");

        Browser marta = signInWithCode(new Browser(KRAAL, port), MARTA);
        assertThat(read(marta.call("GET", "/v1/accounts/me/contexts", null)).path("secondFactorActive").asBoolean()).isTrue();
        assertThat(marta.call("PUT", "/v1/session/context", "{\"groupId\":\"" + SeedData.group("brezo") + "\"}").statusCode()).isEqualTo(200);
        assertThat(marta.call("GET", "/v1/kraal/summary", null).statusCode()).isEqualTo(200);

        // One web's session is worth nothing in the other's API, not even renamed.
        problem(marta.call("GET", "/v1/family/home", null), 401, "unauthenticated");
        Browser renamed = browser();
        renamed.cookies().put(COOKIE, marta.cookies().get("__Host-mikraal-kraal"));
        problem(renamed.call("GET", "/v1/family/home", null), 401, "session-closed");
        problem(signIn(browser(), ANA).call("GET", "/v1/kraal/summary", null), 401, "unauthenticated");
    }

    static int setGroup(Browser b, String group) throws Exception {
        return b.call("PUT", "/v1/session/context", "{\"groupId\":\"" + SeedData.group(group) + "\"}").statusCode();
    }

    static String activeGroup(Browser b) throws Exception {
        return read(b.call("GET", "/v1/accounts/me/contexts", null)).path("activeGroupId").asString("none");
    }

    @Test
    void changing_group_in_one_web_does_not_change_it_in_the_other_of_the_same_browser() throws Exception {
        // Carmen is family in Brezo and scouter in Drago.
        String brezo = SeedData.group("brezo").toString(), drago = SeedData.group("drago").toString();
        Browser family = signInWithCode(browser(), CARMEN);
        Browser kraal = signInWithCode(family.at(KRAAL), CARMEN);
        assertThat(setGroup(family, "brezo")).isEqualTo(200);
        assertThat(activeGroup(kraal)).isEqualTo("none");
        problem(kraal.call("GET", "/v1/kraal/workspace", null), 409, "no-active-group");

        assertThat(setGroup(kraal, "drago")).isEqualTo(200);
        assertThat(activeGroup(family)).isEqualTo(brezo);
        assertThat(kraal.call("GET", "/v1/kraal/workspace", null).statusCode()).isEqualTo(200);
        String hugo = SeedData.person("brezo", "hugo").toString();
        assertThat(family.call("GET", "/v1/family/children", null).body()).contains(hugo);

        // The other way round, and each works in its own: in Brezo she has no position.
        assertThat(setGroup(kraal, "brezo")).isEqualTo(200);
        assertThat(setGroup(family, "drago")).isEqualTo(200);
        problem(kraal.call("GET", "/v1/kraal/workspace", null), 403, "not-linked-to-group");
        assertThat(family.call("GET", "/v1/family/children", null).body()).doesNotContain(hugo);
        assertThat(activeGroup(kraal)).isEqualTo(brezo);
        assertThat(activeGroup(family)).isEqualTo(drago);

        // Saying another web or group in the request changes nothing.
        assertThat(kraal.call("PUT", "/v1/session/context?web=family", "{\"groupId\":\"" + brezo + "\",\"web\":\"family\"}",
                "X-Web", "family").statusCode()).isIn(200, 400);
        assertThat(activeGroup(family)).isEqualTo(drago);

        // It outlasts signing in again while the provider keeps its session.
        family.navigate(start(family, "sign-in", null));
        assertThat(activeGroup(family)).isEqualTo(drago);
    }

    // --- How long it lasts in each web, and the provider's single sign-on (S192) ---

    static int me(Browser b) throws Exception {
        return b.call("GET", "/v1/accounts/me", null).statusCode();
    }

    @Test
    void the_kraal_lasts_two_hours_without_use_and_ten_since_signing_in() throws Exception {
        Browser unused = signInWithCode(new Browser(KRAAL, port), MARTA);
        assertThat(unused.setCookies.getLast()).doesNotContain("Max-Age=2592000");
        assertThat(unused.setCookies).anyMatch(c -> c.startsWith("__Host-mikraal-kraal=") && c.contains("Max-Age=36000"));
        Browser used = signInWithCode(new Browser(KRAAL, port), CARMEN);
        later(Duration.ofMinutes(119));
        assertThat(me(used)).isEqualTo(200);
        later(Duration.ofMinutes(2));
        problem(unused.call("GET", "/v1/accounts/me", null), 401, "session-closed");
        assertThat(state(unused).path("ended").asBoolean()).isTrue();
        // Used every so often, it goes on: 121 minutes so far. Until ten hours, however much it is used.
        for (int minutes = 121; minutes < 590; minutes += 110) {
            assertThat(me(used)).as("minute " + minutes).isEqualTo(200);
            later(Duration.ofMinutes(110));
        }
        ((AdjustableClock) clock).reset();
        later(Duration.ofMinutes(598));
        assertThat(me(used)).isEqualTo(200);
        later(Duration.ofMinutes(3));
        problem(used.call("GET", "/v1/accounts/me", null), 401, "session-closed");
    }

    @Test
    void a_familys_lasts_thirty_days_with_or_without_use() throws Exception {
        Browser b = signIn(browser(), ANA);
        assertThat(b.setCookies).anyMatch(c -> c.startsWith(COOKIE + "=") && c.contains("Max-Age=2592000"));
        later(Duration.ofDays(29));
        assertThat(me(b)).isEqualTo(200);
        later(Duration.ofDays(1).plusSeconds(1));
        problem(b.call("GET", "/v1/accounts/me", null), 401, "session-closed");
    }

    static java.time.Instant expiry(String person) throws Exception {
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "access_owner", "access_owner");
             Statement s = c.createStatement(); ResultSet rs = s.executeQuery("select max(expires_at) from access.web_session "
                     + "where web = 'kraal' and idp_subject = '" + SeedData.subject(person) + "'")) {
            rs.next();
            return rs.getTimestamp(1).toInstant();
        }
    }

    @Test
    void the_use_is_noted_down_once_a_minute_at_most_and_what_needs_no_session_does_not_count() throws Exception {
        Browser b = signInWithCode(new Browser(KRAAL, port), MARTA);
        java.time.Instant opened = expiry("marta");
        later(Duration.ofSeconds(30));
        assertThat(me(b)).isEqualTo(200);
        assertThat(expiry("marta")).isEqualTo(opened);
        later(Duration.ofSeconds(60));
        // Setting off to sign in again does not use the session.
        start(b, "sign-in", null);
        assertThat(expiry("marta")).isEqualTo(opened);
        assertThat(me(b)).isEqualTo(200);
        assertThat(Duration.between(opened, expiry("marta"))).isBetween(Duration.ofSeconds(89), Duration.ofSeconds(110));
    }

    @Test
    void with_the_family_app_open_the_kraal_asks_for_the_password_and_the_second_factor_again() throws Exception {
        Browser family = signInWithCode(browser(), MARTA);
        Browser kraal = family.at(KRAAL);
        assertThat(stage(kraal)).isEqualTo("anonymous");
        String url = start(kraal, "sign-in", null);
        assertThat(Browser.query(url)).containsEntry("client_id", "mikraal-kraal").containsEntry("prompt", "login")
                .containsEntry("max_age", "0").containsEntry("redirect_uri", KRAAL + "/v1/session/callback");
        problem(kraal.call("GET", "/v1/kraal/summary", null), 401, "unauthenticated");
        signInWithCode(kraal, MARTA);
        assertThat(kraal.call("PUT", "/v1/session/context", "{\"groupId\":\"" + SeedData.group("brezo") + "\"}").statusCode()).isEqualTo(200);
        assertThat(kraal.call("GET", "/v1/kraal/summary", null).statusCode()).isEqualTo(200);
        // Both cookies travel to both, as on localhost: each web gets its own.
        assertThat(family.cookies()).containsKeys(COOKIE, "__Host-mikraal-kraal");
        assertThat(stage(family)).isEqualTo("signed-in");
        assertThat(family.call("GET", "/v1/family/home", null).statusCode()).isNotEqualTo(401);
        problem(family.call("GET", "/v1/kraal/summary", null), 401, "unauthenticated");
        problem(kraal.call("GET", "/v1/family/home", null), 401, "unauthenticated");
    }

    @Test
    void removing_from_the_address_that_the_kraal_asks_again_opens_nothing() throws Exception {
        Browser family = signInWithCode(browser(), MARTA);
        Thread.sleep(2500);
        for (String without : List.of("&prompt=login", "&max_age=0", "&prompt=login|&max_age=0")) {
            Browser kraal = family.at(KRAAL);
            String url = start(kraal, "sign-in", null);
            for (String p : without.split("\\|")) {
                assertThat(url).contains(p);
                url = url.replace(p, "");
            }
            HttpResponse<String> r = kraal.navigate(url);
            if (r.statusCode() == 200) {
                // The provider still asks.
                assertThat(r.body()).as(without).contains("name=\"password\"");
                continue;
            }
            assertThat(kraal.last()).as(without).isEqualTo(KRAAL + "/entrando?error=sign-in-failed");
            assertThat(kraal.cookies()).doesNotContainKey("__Host-mikraal-kraal");
            assertThat(without).contains("prompt");
        }
        assertThat(stage(family)).isEqualTo("signed-in");
    }

    @Test
    void after_signing_in_to_the_kraal_the_family_app_opens_without_asking_for_a_while() throws Exception {
        Browser kraal = signInWithCode(new Browser(KRAAL, port), MARTA);
        Browser family = kraal.at(FAMILY);
        String url = start(family, "sign-in", null);
        assertThat(Browser.query(url)).containsEntry("max_age", "1800").doesNotContainKey("prompt");
        family.navigate(url);
        assertThat(family.last()).isEqualTo(LANDING);
        assertThat(stage(family)).isEqualTo("signed-in");
    }

    @Test
    void signing_in_again_always_asks_for_the_password_and_comes_back_to_the_same_person() throws Exception {
        Browser family = signInWithCode(browser(), MARTA);
        String url = start(family, "sign-in-again", "/familia");
        assertThat(Browser.query(url)).containsEntry("max_age", "0").containsEntry("prompt", "login");
        HttpResponse<String> page = family.navigate(url);
        assertThat(page.statusCode()).isEqualTo(200);
        assertThat(page.body()).contains("name=\"password\"");
        // Leaving it halfway closes nothing.
        assertThat(stage(family)).isEqualTo("signed-in");
    }

    @Test
    void closing_one_web_closes_the_other_of_that_browser_and_neither_gets_stuck() throws Exception {
        Browser family = signInWithCode(browser(), MARTA);
        Browser kraal = signInWithCode(family.at(KRAAL), MARTA);
        Browser elsewhere = signInWithCode(browser(), MARTA);
        assertThat(kraal.call("DELETE", "/v1/session", null).statusCode()).isEqualTo(204);
        problem(family.call("GET", "/v1/accounts/me", null), 401, "session-closed");
        assertThat(state(family).path("ended").asBoolean()).isTrue();
        assertThat(stage(elsewhere)).isEqualTo("signed-in");
        signInWithCode(family, MARTA);
        signInWithCode(kraal, MARTA);
    }

    @Test
    void when_the_kraal_expires_the_provider_forgets_the_person_unless_the_family_app_is_open() throws Exception {
        // What other tests left, some of it used hours later.
        later(Duration.ofDays(31));
        sessions.removeExpired();
        assertThat(count("web_session")).isZero();
        ((AdjustableClock) clock).reset();
        Browser shared = signInWithCode(new Browser(KRAAL, port), MARTA);
        Browser family = signInWithCode(browser(), CARMEN);
        signInWithCode(family.at(KRAAL), CARMEN);
        later(Duration.ofMinutes(121));
        provider.fail = true;
        try {
            sessions.removeExpired();
        } finally {
            provider.fail = false;
        }
        assertThat(count("web_session where web = 'kraal' and idp_subject = '" + SeedData.subject("marta") + "'")).isPositive();
        sessions.removeExpired();
        assertThat(count("web_session where web = 'kraal'")).isZero();
        assertThat(me(family)).isEqualTo(200);
        // Somebody else on that computer.
        signInWithCode(shared, CARMEN);
        assertThat(state(shared).path("account").path("email").asString()).isEqualTo(CARMEN);
    }

    // --- What is kept and what is written ---

    static long count(String from) throws Exception {
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "access_owner", "access_owner");
             Statement s = c.createStatement(); ResultSet rs = s.executeQuery("select count(*) from access." + from)) {
            rs.next();
            return rs.getLong(1);
        }
    }

    @Test
    void what_has_expired_is_deleted_and_the_rest_stays() throws Exception {
        sessions.removeExpired();
        Browser b = signIn(browser(), ANA);
        start(browser(), "sign-in", null);
        long attempts = count("sign_in_attempt");
        later(Duration.ofMinutes(20));
        sessions.removeExpired();
        assertThat(count("sign_in_attempt")).isEqualTo(attempts);
        assertThat(b.call("GET", "/v1/accounts/me", null).statusCode()).isEqualTo(200);
        later(Duration.ofMinutes(61));
        assertThat(sessions.removeExpired()).isPositive();
        assertThat(count("sign_in_attempt")).isZero();
        assertThat(b.call("GET", "/v1/accounts/me", null).statusCode()).isEqualTo(200);
        later(Duration.ofDays(30));
        assertThat(sessions.removeExpired()).isPositive();
        assertThat(count("web_session")).isZero();
    }

    @Test
    void neither_the_log_nor_the_database_have_tokens_identifiers_or_emails(CapturedOutput output) throws Exception {
        LocalKeycloak.ANSWERS.clear();
        Browser b = browser();
        List<String> secrets = new ArrayList<>();
        String url = start(b, "sign-in", "/grupos/" + SeedData.group("brezo"));
        secrets.addAll(b.cookies().values());
        String back = callback(b, url);
        secrets.addAll(List.of(Browser.query(back).get("code"), Browser.query(back).get("state"), Browser.query(url).get("nonce")));
        b.open(back);
        b.open(back);
        b.forgetProvider();
        signIn(b, ANA);
        secrets.add(b.cookies().get(COOKIE));
        later(Duration.ofMinutes(6));
        b.call("GET", "/v1/accounts/me", null);
        b.call("GET", "/v1/test/failure", null);
        LocalKeycloak.fail = true;
        later(Duration.ofMinutes(6));
        b.call("GET", "/v1/accounts/me", null);
        b.call("DELETE", "/v1/session", null);
        LocalKeycloak.fail = false;
        for (String answer : LocalKeycloak.ANSWERS) {
            JsonNode n = answer.isBlank() ? JSON.createObjectNode() : JSON.readTree(answer);
            for (String k : List.of("access_token", "refresh_token", "id_token")) {
                if (n.has(k)) {
                    secrets.add(n.path(k).asString());
                }
            }
        }
        secrets.remove("/grupos/" + SeedData.group("brezo"));
        assertThat(secrets).hasSizeGreaterThan(10);

        String database;
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "access_owner", "access_owner"); Statement s = c.createStatement();
             ResultSet rs = s.executeQuery("select string_agg(encode(access_token, 'escape') || encode(refresh_token, 'escape') "
                     + "|| encode(id_hash, 'escape') || w::text, ' ') from access.web_session w")) {
            rs.next();
            database = rs.getString(1);
        }
        assertThat(database).contains(SeedData.subject("ana"));
        // The log did get written meanwhile.
        assertThat(output.getAll()).contains("Internal error id=").contains("the identity provider failed to");
        for (String secret : secrets) {
            assertThat(output.getAll()).doesNotContain(secret);
            assertThat(database).doesNotContain(secret);
        }
        assertThat(output.getAll()).doesNotContain(ANA).doesNotContain(LocalKeycloak.PASSWORD).doesNotContain(LocalKeycloak.APP_SECRET);
        assertThat(database).doesNotContain(ANA);
        // No token in any address the browser opened.
        assertThat(b.visited).noneMatch(v -> v.contains("token=") || v.contains("eyJ"));
    }
}
