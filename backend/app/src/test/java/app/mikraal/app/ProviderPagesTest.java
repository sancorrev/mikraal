package app.mikraal.app;

import static app.mikraal.app.testing.LocalKeycloak.FAMILY;
import static app.mikraal.app.testing.LocalKeycloak.KRAAL;
import static app.mikraal.app.testing.LocalKeycloak.PAUSE_SECONDS;
import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.Browser;
import app.mikraal.app.testing.LocalKeycloak;
import app.mikraal.app.testing.Mailbox;
import app.mikraal.app.testing.Mailbox.Email;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;

/**
 * Package 02, S31: mikraal's pages and emails in the local Keycloak. Above all, that neither signing up nor recovering the
 * password says whether an email has an account. How they look is tested in a browser (web/family/e2e-real).
 */
class ProviderPagesTest {

    static final String ANA = "ana.campos@example.com";
    static final String PASSWORD = "a-made-up-password";
    static final String SENT = "Te hemos escrito";
    static final String CONFIRM = "Confirma tu correo en mikraal";
    static final String NOTICE = "Ya tienes cuenta en mikraal";
    static final String RECOVER = "Elige otra contraseña en mikraal";

    static String somebody() {
        return "pages-" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
    }

    static Browser browser() {
        return new Browser(FAMILY, 0);
    }

    static String start(String web, String extra) {
        String client = web.equals(FAMILY) ? "mikraal-app" : "mikraal-kraal";
        return LocalKeycloak.oidc("auth") + "?response_type=code&scope=openid&client_id=" + client + "&redirect_uri=" + web
                + "/v1/session/callback&state=s&nonce=n&code_challenge=" + "E".repeat(43) + "&code_challenge_method=S256" + extra;
    }

    static HttpResponse<String> signUp(Browser b, String email) throws Exception {
        return b.submit(b.navigate(start(FAMILY, "&prompt=create")), Map.of("email", email));
    }

    static HttpResponse<String> recover(Browser b, String email) throws Exception {
        HttpResponse<String> signIn = b.navigate(start(FAMILY, ""));
        return b.submit(b.navigate(LocalKeycloak.url() + link(signIn, "reset-credentials")), Map.of("username", email));
    }

    static String link(HttpResponse<String> page, String containing) {
        var m = Pattern.compile("href=\"(?:https?://[^/\"]+)?(/[^\"]*" + containing + "[^\"]*)\"").matcher(page.body());
        assertThat(m.find()).as(containing).isTrue();
        return m.group(1).replace("&amp;", "&");
    }

    /** An account as those of the seed: verified and with a password. */
    static String account(String email, boolean verified) throws Exception {
        assertThat(LocalKeycloak.admin("POST", "/users", """
                {"username":"%s","email":"%s","enabled":true,"emailVerified":%s,
                 "credentials":[{"type":"password","value":"%s","temporary":false}]}"""
                .formatted(email, email, verified, PASSWORD)).statusCode()).isEqualTo(201);
        return email;
    }

    /** The page without what is different every time, whoever it is. */
    static String shape(HttpResponse<String> page, String email) {
        return page.statusCode() + page.body().replace(email, "EMAIL")
                .replaceAll("(session_code|execution|tab_id|client_data)=[^&\"\\\\]+", "$1=X").replaceAll("data-attempt=\"[^\"]*\"", "")
                .replaceAll("data-seconds-left=\"\\d+\"", "");
    }

    static boolean signsIn(String email, String password) throws Exception {
        Browser b = browser();
        return b.submitsAndLeaves(b.navigate(start(FAMILY, "")), Map.of("username", email, "password", password));
    }

    // --- Signing up ---

    @Test
    void signing_up_looks_the_same_with_an_email_that_has_an_account_and_only_its_owner_finds_out() throws Exception {
        String known = account(somebody(), true);
        String unknown = somebody();
        HttpResponse<String> withAccount = signUp(browser(), known);
        HttpResponse<String> without = signUp(browser(), unknown);
        assertThat(without.body()).contains(SENT).contains(unknown);
        assertThat(shape(withAccount, known)).isEqualTo(shape(without, unknown));
        assertThat(withAccount.headers().map().keySet()).isEqualTo(without.headers().map().keySet());

        Email notice = Mailbox.waitFor(known, 1).getFirst();
        assertThat(notice.subject()).isEqualTo(NOTICE);
        assertThat(notice.link()).isEqualTo(FAMILY + "/entrar");
        assertThat(notice.text()).contains("He olvidado la contraseña").doesNotContain("action-token");
        assertThat(Mailbox.waitFor(unknown, 1).getFirst().subject()).isEqualTo(CONFIRM);

        assertThat(signsIn(known, PASSWORD)).as("the account is as it was").isTrue();
    }

    @Test
    void also_when_asking_for_another_email_or_correcting_it() throws Exception {
        String known = account(somebody(), true);
        String unknown = somebody();
        Browser a = browser();
        Browser b = browser();
        HttpResponse<String> withAccount = signUp(a, known);
        HttpResponse<String> without = signUp(b, unknown);
        // Too soon: it says how long is left and nothing is sent.
        withAccount = a.submit(withAccount, Map.of("again", "yes"));
        without = b.submit(without, Map.of("again", "yes"));
        assertThat(without.body()).contains("para pedir otro correo");
        assertThat(shape(withAccount, known).replaceAll("Espera \\d", "")).isEqualTo(shape(without, unknown).replaceAll("Espera \\d", ""));
        Thread.sleep(PAUSE_SECONDS * 1000L + 100);
        withAccount = a.submit(withAccount, Map.of("again", "yes"));
        without = b.submit(without, Map.of("again", "yes"));
        assertThat(without.body()).contains("Te hemos enviado otro correo");
        assertThat(shape(withAccount, known)).isEqualTo(shape(without, unknown));
        assertThat(Mailbox.waitFor(known, 2)).hasSize(2);
        assertThat(Mailbox.waitFor(unknown, 2)).hasSize(2);

        // Back to the form with what was written, to change it.
        withAccount = a.submit(withAccount, Map.of("change", "yes"));
        without = b.submit(without, Map.of("change", "yes"));
        assertThat(without.body()).contains("value=\"" + unknown + "\"");
        assertThat(shape(withAccount, known)).isEqualTo(shape(without, unknown));
        String corrected = somebody();
        assertThat(b.submit(without, Map.of("email", corrected)).body()).contains(SENT).contains(corrected);
        assertThat(Mailbox.waitFor(corrected, 1)).hasSize(1);
    }

    @Test
    void the_form_asks_for_an_email_and_says_what_is_wrong_with_it() throws Exception {
        Browser b = browser();
        HttpResponse<String> form = b.submit(b.navigate(start(FAMILY, "&prompt=create")), Map.of("email", ""));
        assertThat(form.body()).contains("aria-invalid=\"true\"").contains("Escribe tu correo.").contains("role=\"alert\"");
        assertThat(b.submit(form, Map.of("email", "no-es-un-correo")).body()).contains("Escribe un correo completo");
    }

    @Test
    void an_address_gets_five_emails_an_hour_at_most_and_the_page_does_not_say_it_is_over() throws Exception {
        String known = account(somebody(), true);
        String page = null;
        for (int i = 0; i < 7; i++) {
            HttpResponse<String> r = signUp(browser(), known);
            assertThat(r.body()).contains(SENT);
            assertThat(page == null || page.equals(shape(r, known))).isTrue();
            page = shape(r, known);
            Thread.sleep(1100);
        }
        assertThat(Mailbox.of(known)).hasSize(5);
    }

    @Test
    void a_new_account_starts_with_the_password_chosen_after_opening_the_link() throws Exception {
        String email = somebody();
        Browser b = browser();
        signUp(b, email);
        HttpResponse<String> password = b.navigate(Mailbox.waitFor(email, 1).getFirst().link());
        assertThat(password.body()).contains("name=\"password-new\"").contains("autocomplete=\"new-password\"")
                .contains("value=\"" + email + "\" autocomplete=\"username\"");
        HttpResponse<String> wrong = b.submit(password, Map.of("password-new", "short", "password-confirm", "short"));
        assertThat(wrong.body()).contains("Tiene que tener al menos 12 caracteres.");
        assertThat(b.submitAndStop(wrong, Map.of("password-new", PASSWORD, "password-confirm", PASSWORD))).isNotBlank();
        assertThat(signsIn(email, PASSWORD)).isTrue();
    }

    /** Somebody could have left an account of another person's email waiting with a password of their own. */
    @Test
    void whoever_verifies_an_account_that_never_was_chooses_its_password_again() throws Exception {
        String email = account(somebody(), false);
        Browser b = browser();
        signUp(b, email);
        Email confirm = Mailbox.waitFor(email, 1).getFirst();
        assertThat(confirm.subject()).isEqualTo(CONFIRM);
        HttpResponse<String> password = b.navigate(confirm.link());
        assertThat(password.body()).contains("name=\"password-new\"");
        b.submitAndStop(password, Map.of("password-new", "another-made-up-one", "password-confirm", "another-made-up-one"));
        assertThat(signsIn(email, PASSWORD)).isFalse();
        assertThat(signsIn(email, "another-made-up-one")).isTrue();
    }

    // --- The link ---

    @Test
    void in_another_browser_the_link_says_what_happens_and_goes_on_there() throws Exception {
        String email = somebody();
        signUp(browser(), email);
        String link = Mailbox.waitFor(email, 1).getFirst().link();
        Browser phone = browser();
        HttpResponse<String> asks = phone.navigate(link);
        assertThat(asks.body()).contains("Has abierto el enlace en un navegador distinto").contains(email.replace("@", "&#64;"));
        HttpResponse<String> password = phone.navigate(LocalKeycloak.url() + link(asks, "action-token"));
        HttpResponse<String> done = phone.submit(password, Map.of("password-new", PASSWORD, "password-confirm", PASSWORD));
        assertThat(done.body()).contains("Ya puedes entrar con tu correo y tu contraseña").contains(FAMILY + "/entrar");
        assertThat(signsIn(email, PASSWORD)).isTrue();

        // Used already: it says so and opens nothing.
        HttpResponse<String> again = browser().navigate(link);
        assertThat(again.body()).contains("Tu correo ya estaba confirmado").doesNotContain("password-new");
    }

    /** The whole realm goes back: what is missing would be set as in a new one. */
    static int linksLast(int seconds) throws Exception {
        String realm = LocalKeycloak.admin("GET", "", null).body();
        return LocalKeycloak.admin("PUT", "", realm.replaceAll("(\"actionTokenGeneratedByUserLifespan.verify-email\":)\"\\d+\"", "$1\"" + seconds + "\"")).statusCode();
    }

    @Test
    void a_link_that_has_expired_says_how_to_go_on() throws Exception {
        String email = somebody();
        Browser b = browser();
        try {
            assertThat(linksLast(1)).isEqualTo(204);
            signUp(b, email);
        } finally {
            linksLast(3600);
        }
        String link = Mailbox.waitFor(email, 1).getFirst().link();
        Thread.sleep(2100);
        assertThat(browser().navigate(link).body()).contains("Este enlace ha caducado").contains(FAMILY + "/entrar");
        assertThat(b.navigate(link).body()).contains("Ese enlace ha caducado. Empieza otra vez");
    }

    // --- Recovering the password ---

    @Test
    void recovering_looks_the_same_with_and_without_an_account_and_has_the_same_limit() throws Exception {
        String known = account(somebody(), true);
        String unknown = somebody();
        HttpResponse<String> withAccount = recover(browser(), known);
        HttpResponse<String> without = recover(browser(), unknown);
        assertThat(without.body()).contains("Si hay una cuenta con ese correo");
        assertThat(shape(withAccount, known)).isEqualTo(shape(without, unknown));
        assertThat(Mailbox.waitFor(known, 1).getFirst().subject()).isEqualTo(RECOVER);
        for (int i = 0; i < 6; i++) {
            Thread.sleep(1100);
            assertThat(shape(recover(browser(), known), known)).isEqualTo(shape(without, unknown));
        }
        assertThat(Mailbox.of(known)).hasSize(5);
        assertThat(Mailbox.of(unknown)).isEmpty();
    }

    @Test
    void the_link_to_recover_works_once() throws Exception {
        String email = account(somebody(), true);
        Browser b = browser();
        recover(b, email);
        String link = Mailbox.waitFor(email, 1).getFirst().link();
        HttpResponse<String> password = b.navigate(link);
        b.submitAndStop(password, Map.of("password-new", "another-made-up-one", "password-confirm", "another-made-up-one"));
        assertThat(signsIn(email, "another-made-up-one")).isTrue();
        assertThat(signsIn(email, PASSWORD)).isFalse();
        assertThat(browser().navigate(link).body()).contains("Este enlace ha caducado o ya se ha usado").doesNotContain("password-new");
    }

    @Test
    void the_mailbox_does_not_take_the_place_of_the_second_factor() throws Exception {
        String elena = "elena.soto@example.com";
        Browser b = browser();
        recover(b, elena);
        HttpResponse<String> code = b.navigate(Mailbox.waitFor(elena, 1).getFirst().link());
        // In another browser it would ask first; in this one, straight to the code.
        assertThat(code.body()).contains("name=\"otp\"").doesNotContain("password-new");
        assertThat(b.submit(code, Map.of("otp", "000000")).body()).contains("Ese código no es el correcto");
    }

    // --- Signing in ---

    @Test
    void a_wrong_password_an_account_that_is_not_there_and_one_locked_say_the_same() throws Exception {
        String email = account(somebody(), true);
        String nobody = somebody();
        Browser b = browser();
        HttpResponse<String> wrong = b.submit(b.navigate(start(FAMILY, "")), Map.of("username", email, "password", "no"));
        Browser c = browser();
        HttpResponse<String> missing = c.submit(c.navigate(start(FAMILY, "")), Map.of("username", nobody, "password", "no"));
        assertThat(wrong.body()).contains("El correo o la contraseña no son correctos.");
        assertThat(shape(wrong, email)).isEqualTo(shape(missing, nobody));
        HttpResponse<String> locked = wrong;
        for (int i = 0; i < 11; i++) {
            locked = b.submit(locked, Map.of("username", email, "password", "no"));
        }
        assertThat(signsIn(email, PASSWORD)).as("locked for a while").isFalse();
        assertThat(shape(locked, email)).isEqualTo(shape(missing, nobody));
    }

    // --- All of them ---

    @Test
    void from_the_kraal_web_no_page_takes_the_person_for_a_family() throws Exception {
        for (String page : List.of(browser().navigate(start(KRAAL, "&prompt=create")).body(), browser().navigate(start(KRAAL, "")).body())) {
            assertThat(page).doesNotContainIgnoringCase("hijo").doesNotContainIgnoringCase("famili").contains(KRAAL + "/");
        }
        assertThat(browser().navigate(start(FAMILY, "&prompt=create")).body()).contains("todos tus hijos");
    }

    @Test
    void the_pages_only_load_what_is_theirs_and_no_other_site_can_frame_them() throws Exception {
        HttpResponse<String> page = browser().navigate(start(FAMILY, ""));
        assertThat(page.headers().firstValue("Content-Security-Policy").orElseThrow())
                .contains("default-src 'none'", "script-src 'self'", "style-src 'self'", "frame-ancestors 'none'", "base-uri 'none'")
                .doesNotContain("unsafe").doesNotContain("*");
        assertThat(page.headers().firstValue("Referrer-Policy")).hasValue("no-referrer");
        assertThat(page.body()).doesNotContain("style=\"").doesNotContain("onclick").doesNotContain("onsubmit");
        assertThat(Pattern.compile("(?:src|href)=\"(?!/|" + LocalKeycloak.url() + "|" + FAMILY + ")").matcher(page.body()).find()).isFalse();
    }

    @Test
    void in_the_persons_language_and_what_nobody_has_translated_in_spanish() throws Exception {
        String valencian = browser().navigate(start(FAMILY, "&ui_locales=ca-ES-valencia%20ca-ES%20es-ES")).body();
        assertThat(valencian).contains("Contrasenya").contains("de nuevo").contains("lang=\"ca-ES-valencia\"");
        assertThat(browser().navigate(start(FAMILY, "&ui_locales=ca-ES%20es-ES")).body()).contains("Contrasenya");
        assertThat(browser().navigate(start(FAMILY, "&ui_locales=eu-ES%20es-ES")).body()).contains("Pasahitza").contains("de nuevo");
        for (String other : List.of("en", "fr", "")) {
            assertThat(browser().navigate(start(FAMILY, "&ui_locales=" + other)).body()).contains("Contraseña").contains("lang=\"es\"");
        }
    }

    @Test
    void what_nobody_here_uses_is_mikraals_page_too() throws Exception {
        for (String path : List.of("/account", "/device", "/nothing", "/login-actions/action-token?key=x&client_id=mikraal-app",
                "/login-actions/authenticate?client_id=mikraal-app", "/protocol/openid-connect/logout",
                "/protocol/openid-connect/auth?client_id=nobody", "/protocol/openid-connect/auth?client_id=mikraal-app&redirect_uri=http://evil.example")) {
            HttpResponse<String> r = browser().navigate(LocalKeycloak.issuer() + path);
            assertThat(r.body()).as(path).contains("css/mikraal.css").contains("lang=\"es\"").doesNotContain("evil.example");
        }
    }

    @Test
    void the_emails_say_nothing_of_the_person_and_have_a_plain_version() throws Exception {
        String email = account(somebody(), true);
        LocalKeycloak.admin("PUT", "/users/" + LocalKeycloak.admin("GET", "/users?email=" + email, null).body()
                .replaceAll(".*?\"id\":\"([^\"]+)\".*", "$1"), "{\"email\":\"" + email + "\",\"firstName\":\"Nora\",\"lastName\":\"Inventada\"}");
        recover(browser(), email);
        signUp(browser(), email);
        for (Email e : Mailbox.waitFor(email, 2)) {
            assertThat(e.subject() + e.text() + e.html()).doesNotContain("Nora").doesNotContain("Inventada").doesNotContain("<img").contains("mikraal");
            assertThat(e.text()).doesNotContain("<");
            assertThat(e.html()).contains(e.link().replace("&", "&amp;"));
        }
    }

    @Test
    void keycloak_writes_no_email_link_nor_password_in_its_log() throws Exception {
        String email = somebody();
        Browser b = browser();
        signUp(b, email);
        String link = Mailbox.waitFor(email, 1).getFirst().link();
        b.submitAndStop(b.navigate(link), Map.of("password-new", PASSWORD, "password-confirm", PASSWORD));
        signsIn(email, "no");
        recover(browser(), ANA);
        assertThat(LocalKeycloak.logs()).contains("imported").doesNotContain("@example.com").doesNotContain(PASSWORD)
                .doesNotContain("action-token").doesNotContain(Browser.query(link).get("key"));
    }
}
