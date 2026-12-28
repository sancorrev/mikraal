package app.mikraal.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.email.GoogleMailbox;
import app.mikraal.platform.email.MailboxProvider;
import app.mikraal.platform.email.MailboxProvider.Access;
import app.mikraal.platform.email.MailboxProvider.AccessRefused;
import app.mikraal.platform.email.MailboxProvider.Connection;
import app.mikraal.platform.email.MailboxProvider.Disconnected;
import app.mikraal.platform.email.MailboxProvider.Rejected;
import app.mikraal.platform.email.MailboxProvider.Unavailable;
import app.mikraal.platform.email.MicrosoftMailbox;
import app.mikraal.platform.testing.FakeMailProviders;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 11: the Google and Microsoft adapters against a simulated server ({@link FakeMailProviders}). They have never
 * been run against the real services.
 */
class MailboxProvidersTest {

    static final FakeMailProviders SERVER = new FakeMailProviders();
    static final URI BACK = URI.create("https://kraal.example.com/settings/email-account");
    static final String VERIFIER = "a-verifier-of-at-least-forty-three-characters-long";
    static final EmailChannel.Email EMAIL = new EmailChannel.Email("test.family@example.com", "Novedades del Grupo Ñ", "Entra en la app.");

    @AfterAll
    static void stop() {
        SERVER.close();
    }

    @BeforeEach
    void reset() {
        SERVER.reset();
    }

    static MailboxProvider provider(String name) {
        JsonMapper json = JsonMapper.builder().build();
        String id = FakeMailProviders.CLIENT_ID;
        String secret = FakeMailProviders.CLIENT_SECRET;
        return "google".equals(name)
                ? new GoogleMailbox(id, secret, BACK, SERVER.url("/google/auth"), SERVER.url("/google/token"), SERVER.url("/google/revoke"),
                        SERVER.url("/google"), json, Clock.systemUTC())
                : new MicrosoftMailbox(id, secret, BACK, SERVER.url("/microsoft/auth"), SERVER.url("/microsoft/token"),
                        SERVER.url("/microsoft"), json, Clock.systemUTC());
    }

    static String scope(String name) {
        return "google".equals(name) ? FakeMailProviders.GOOGLE_SEND : FakeMailProviders.MICROSOFT_SEND;
    }

    static String challenge() throws Exception {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(
                MessageDigest.getInstance("SHA-256").digest(VERIFIER.getBytes(StandardCharsets.US_ASCII)));
    }

    static String code(MailboxProvider p, String scope) throws Exception {
        return SERVER.consent(p.authorizationUrl("a-state", challenge()), "grupo@example.com", scope);
    }

    static Connection connected(MailboxProvider p) throws Exception {
        return p.connect(code(p, scope(p.name())), VERIFIER);
    }

    @ParameterizedTest
    @ValueSource(strings = {"google", "microsoft"})
    void the_page_asks_only_for_permission_to_send(String name) throws Exception {
        URI url = provider(name).authorizationUrl("a-state", challenge());
        Map<String, String> q = FakeMailProviders.fields(url.getRawQuery());
        assertThat(q).containsEntry("state", "a-state").containsEntry("code_challenge", challenge()).containsEntry("code_challenge_method", "S256")
                .containsEntry("redirect_uri", BACK.toString()).containsEntry("response_type", "code");
        assertThat(List.of(q.get("scope").split(" "))).containsExactlyInAnyOrderElementsOf("google".equals(name)
                ? List.of("openid", "email", "https://www.googleapis.com/auth/gmail.send")
                : List.of("openid", "email", "offline_access", "https://graph.microsoft.com/Mail.Send"));
        assertThat(url.toString()).doesNotContain(FakeMailProviders.CLIENT_SECRET).doesNotContain(VERIFIER);
    }

    @ParameterizedTest
    @ValueSource(strings = {"google", "microsoft"})
    void once_connected_it_sends_from_the_groups_address(String name) throws Exception {
        MailboxProvider p = provider(name);
        Connection c = connected(p);
        assertThat(c.address()).isEqualTo("grupo@example.com");
        assertThat(c.toString()).doesNotContain(c.credential());
        // The first access came with the connection: nothing else is asked for.
        Access a = p.access(c.credential());
        assertThat(SERVER.refreshes.get()).isZero();
        p.send(a.token(), c.address(), "Grupo Scout Ñandú", EMAIL);
        assertThat(SERVER.sent).hasSize(1);
        assertThat(SERVER.sent.get(0).mime()).contains("<grupo@example.com>").contains("To: test.family@example.com").contains("Entra en la app.");
    }

    @ParameterizedTest
    @ValueSource(strings = {"google", "microsoft"})
    void a_wrong_or_used_code_or_verifier_is_rejected(String name) throws Exception {
        MailboxProvider p = provider(name);
        String code = code(p, scope(name));
        p.connect(code, VERIFIER);
        rejected("code", () -> p.connect(code, VERIFIER));
        rejected("code", () -> p.connect("another", VERIFIER));
        String second = code(p, scope(name));
        rejected("code", () -> p.connect(second, "another-verifier"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"google", "microsoft"})
    void without_permission_to_send_or_with_one_to_read_it_is_rejected(String name) throws Exception {
        MailboxProvider p = provider(name);
        String only = code(p, "openid email");
        rejected("permission", () -> p.connect(only, VERIFIER));
        String read = code(p, scope(name) + ("google".equals(name) ? " https://mail.google.com/" : " https://graph.microsoft.com/Mail.Read"));
        rejected("permission", () -> p.connect(read, VERIFIER));
    }

    static void rejected(String reason, Runnable r) {
        assertThatThrownBy(r::run).isInstanceOfSatisfying(Rejected.class, e -> assertThat(e.reason()).isEqualTo(reason));
    }

    @ParameterizedTest
    @ValueSource(strings = {"google", "microsoft"})
    void an_access_that_expires_early_is_renewed_and_microsofts_new_credential_comes_back(String name) throws Exception {
        MailboxProvider p = provider(name);
        Connection c = connected(p);
        SERVER.expireAccesses();
        String old = p.access(c.credential()).token();
        assertThatThrownBy(() -> p.send(old, c.address(), "Grupo", EMAIL)).isInstanceOf(AccessRefused.class);
        p.forget(c.credential());
        Access renewed = p.access(c.credential());
        assertThat(renewed.renewedCredential() != null).isEqualTo("microsoft".equals(name));
        p.send(renewed.token(), c.address(), "Grupo", EMAIL);
        String now = renewed.renewedCredential() == null ? c.credential() : renewed.renewedCredential();
        assertThat(p.access(now)).isEqualTo(new Access(renewed.token(), null));
        assertThat(SERVER.refreshes.get()).isEqualTo(1);
    }

    @ParameterizedTest
    @ValueSource(strings = {"google", "microsoft"})
    void a_permission_the_group_removed_is_for_good(String name) throws Exception {
        MailboxProvider p = provider(name);
        Connection c = connected(p);
        SERVER.removePermission("grupo@example.com");
        p.forget(c.credential());
        assertThatThrownBy(() -> p.access(c.credential())).isInstanceOf(Disconnected.class);
        Connection other = connected(p);
        String access = p.access(other.credential()).token();
        SERVER.fail(403, "google".equals(name) ? "{\"error\":{\"code\":403,\"errors\":[{\"reason\":\"insufficientPermissions\"}]}}"
                : "{\"error\":{\"code\":\"ErrorAccessDenied\"}}", 1);
        assertThatThrownBy(() -> p.send(access, "grupo@example.com", "Grupo", EMAIL)).isInstanceOf(Disconnected.class);
    }

    @ParameterizedTest
    @ValueSource(strings = {"google", "microsoft"})
    void a_quota_or_an_error_of_the_provider_or_of_the_configuration_passes(String name) throws Exception {
        MailboxProvider p = provider(name);
        Connection c = connected(p);
        String access = p.access(c.credential()).token();
        for (String[] f : new String[][] {{"429", "{}"}, {"503", "<html>grupo@example.com</html>"},
                {"403", "{\"error\":{\"code\":403,\"errors\":[{\"reason\":\"rateLimitExceeded\"}]}}"}}) {
            SERVER.fail(Integer.parseInt(f[0]), f[1], 1);
            assertThatThrownBy(() -> p.send(access, c.address(), "Grupo", EMAIL)).isInstanceOf(Unavailable.class)
                    .hasMessageNotContaining("grupo@example.com");
        }
        p.forget(c.credential());
        for (String[] f : new String[][] {{"500", ""}, {"401", "{\"error\":\"invalid_client\"}"}}) {
            SERVER.fail(Integer.parseInt(f[0]), f[1], 1);
            assertThatThrownBy(() -> p.access(c.credential())).isInstanceOf(Unavailable.class);
        }
        SERVER.fail(503, "", 1);
        String code = code(p, scope(name));
        assertThatThrownBy(() -> p.connect(code, VERIFIER)).isInstanceOf(Unavailable.class);
        // And afterwards it still works.
        assertThat(p.access(c.credential()).token()).isNotBlank();
    }

    @Test
    void disconnecting_revokes_it_at_google_and_never_fails() throws Exception {
        MailboxProvider p = provider("google");
        Connection c = connected(p);
        p.revoke(c.credential());
        assertThat(SERVER.revoked).containsExactly(c.credential());
        assertThatThrownBy(() -> p.access(c.credential())).isInstanceOf(Disconnected.class);
        MailboxProvider microsoft = provider("microsoft");
        microsoft.revoke(connected(microsoft).credential());
        assertThat(SERVER.revoked).hasSize(1);
    }
}
