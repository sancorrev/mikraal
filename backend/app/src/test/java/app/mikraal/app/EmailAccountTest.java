package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SyntheticGroups.Adult;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.FakeMailProviders;
import java.net.URI;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import tools.jackson.databind.JsonNode;

/**
 * Package 11, third part: the group's own mailbox, against a server that answers like Google and Microsoft
 * ({@link FakeMailProviders}). It has never been tried against the real ones.
 */
@ExtendWith(OutputCaptureExtension.class)
class EmailAccountTest extends NotificationFlowTest {

    static final String PATH = "/v1/kraal/email-account";

    @AfterEach
    void providers() {
        MAIL.reset();
    }

    static String scope(String provider) {
        return provider.equals("google") ? FakeMailProviders.GOOGLE_SEND : FakeMailProviders.MICROSOFT_SEND;
    }

    String coordinator(Group g) throws Exception {
        return session(g.coordinator(), g.id());
    }

    URI start(String token, String provider) throws Exception {
        return URI.create(ok(submit("POST", PATH + "/connect", token, "{\"provider\":\"" + provider + "\"}")).path("authorizationUrl").asString());
    }

    static String state(URI url) {
        return FakeMailProviders.fields(url.getRawQuery()).get("state");
    }

    HttpResponse<String> complete(String token, String state, String code) throws Exception {
        return submit("POST", PATH + "/complete", token, "{\"state\":\"" + state + "\",\"code\":\"" + code + "\"}");
    }

    String connect(Group g, String provider) throws Exception {
        String address = "grupo-" + UUID.randomUUID() + "@example.com";
        String token = coordinator(g);
        URI url = start(token, provider);
        JsonNode a = ok(complete(token, state(url), MAIL.consent(url, address, scope(provider))));
        assertThat(a.path("status").asString()).isEqualTo("connected");
        assertThat(a.path("address").asString()).isEqualTo(address);
        return address;
    }

    void notice(Group g) throws Exception {
        ok(submit("POST", "/v1/kraal/notices", session(g.cubsCoordinator(), g.id()), "{\"id\":\"" + Ids.newId() + "\",\"sectionId\":\""
                + g.cubs() + "\",\"text\":\"Aviso inventado\"}"));
    }

    static List<FakeMailProviders.Sent> from(String address) {
        return MAIL.sent.stream().filter(s -> s.address().equals(address)).toList();
    }

    @ParameterizedTest
    @ValueSource(strings = {"google", "microsoft"})
    void the_families_email_leaves_from_the_groups_mailbox_and_its_credentials_stay_hidden(String provider, CapturedOutput output) throws Exception {
        Group g = group(1);
        assertThat(ok(get(PATH, coordinator(g))).path("status").asString()).isEqualTo("none");
        String address = connect(g, provider);
        notice(g);
        flow();
        assertThat(from(address)).hasSize(1);
        assertThat(from(address).get(0).mime()).contains(email(g, 0)).contains(address).doesNotContain("Aviso inventado");
        assertThat(emails.to(email(g, 0))).isEmpty();
        // The credential that Microsoft renews is kept: it goes on after the access expires.
        MAIL.expireAccesses();
        later(Duration.ofHours(2));
        notice(g);
        flow();
        assertThat(from(address)).hasSize(2);
        later(Duration.ofHours(2));
        notice(g);
        flow();
        assertThat(from(address)).hasSize(3);

        String stored = String.join("", all("select coalesce(encode(credential, 'escape'), '') || group_email_account::text"
                + " from activities.group_email_account where tenant_id = '" + g.id() + "'"))
                + all("select a::text from platform.audit a where tenant_id = '" + g.id() + "'")
                + all("select envelope::text from activities.outbox where tenant_id = '" + g.id() + "'");
        String shown = get(PATH, coordinator(g)).body();
        for (String secret : MAIL.secrets) {
            assertThat(stored).doesNotContain(secret);
            assertThat(shown).doesNotContain(secret);
            assertThat(output.getAll()).doesNotContain(secret);
        }
        assertThat(output.getAll()).doesNotContain(address).doesNotContain(FakeMailProviders.CLIENT_SECRET);
        assertThat(all("select action from platform.audit where tenant_id = '" + g.id() + "' and data = 'group.email-account'"))
                .containsExactly("connect");
    }

    @ParameterizedTest
    @ValueSource(strings = {"google", "microsoft"})
    void when_it_is_lost_the_coordination_is_told_from_another_address_and_everything_goes_on(String provider) throws Exception {
        Group g = group(2);
        String phone = phone(mother(g, 0));
        String address = connect(g, provider);
        MAIL.removePermission(address);
        notice(g);
        flow();
        // Nothing is lost: the push leaves and the email too, from mikraal's address.
        assertThat(pushes.to(phone)).hasSize(1);
        assertThat(emails.to(email(g, 0))).hasSize(1);
        assertThat(emails.to(email(g, 1))).hasSize(1);
        later(Duration.ofMinutes(4));
        send();
        assertThat(emails.to(g.coordinator().email())).hasSize(1);
        assertThat(emails.to(g.coordinator().email()).toString()).contains("volver a conectar").doesNotContain(address);
        assertThat(emails.to(g.secretary().email())).isEmpty();
        assertThat(from(address)).isEmpty();
        JsonNode a = ok(get(PATH, coordinator(g)));
        assertThat(a.path("status").asString()).isEqualTo("disconnected");
        assertThat(a.path("address").asString()).isEqualTo(address);
        assertThat(all("select count(*) from activities.group_email_account where tenant_id = '" + g.id() + "' and credential is null"))
                .containsExactly("1");
        // It is said once.
        notice(g);
        flow();
        flow();
        assertThat(emails.to(g.coordinator().email())).hasSize(1);
        assertThat(pushes.to(phone)).hasSize(2);
        // Connected again, it is used again.
        String again = connect(g, provider);
        notice(g);
        flow();
        assertThat(from(again)).hasSize(2);
    }

    @Test
    void if_it_is_connected_again_before_the_warning_leaves_nobody_is_warned() throws Exception {
        Group g = group(1);
        MAIL.removePermission(connect(g, "google"));
        notice(g);
        send();
        connect(g, "google");
        flow();
        assertThat(emails.to(g.coordinator().email())).isEmpty();
        assertThat(outcomes(g.coordinator(), "email-account-disconnected")).containsExactly("no-longer-needed");
    }

    @Test
    void a_failure_that_passes_is_retried_from_the_mailbox_and_at_the_last_attempt_leaves_from_mikraals() throws Exception {
        Group g = group(1);
        String address = connect(g, "google");
        MAIL.fail(503, "{\"error\":\"Down for " + address + "\"}", 1);
        notice(g);
        send();
        assertThat(from(address)).isEmpty();
        assertThat(emails.to(email(g, 0))).isEmpty();
        later(Duration.ofMinutes(5));
        send();
        assertThat(from(address)).hasSize(1);
        MAIL.fail(503, "{}", 1000);
        notice(g);
        for (int i = 0; i < 12; i++) {
            send();
            later(Duration.ofHours(2));
        }
        assertThat(emails.to(email(g, 0))).hasSize(1);
        assertThat(ok(get(PATH, coordinator(g))).path("status").asString()).isEqualTo("connected");
        assertThat(emails.to(g.coordinator().email())).isEmpty();
    }

    @Test
    void the_connection_is_only_of_who_started_it_once_and_for_ten_minutes() throws Exception {
        Group g = group(1);
        Group other = group(1);
        String c = coordinator(g);
        URI url = start(c, "google");
        String code = MAIL.consent(url, "a@example.com", scope("google"));
        problem(complete(c, "other-state", code), 409, "email-connection-expired");
        problem(complete(coordinator(other), state(url), code), 409, "email-connection-expired");
        ok(complete(c, state(url), code));
        problem(complete(c, state(url), code), 409, "email-connection-expired");
        URI late = start(c, "google");
        String lateCode = MAIL.consent(late, "b@example.com", scope("google"));
        later(Duration.ofMinutes(10));
        problem(complete(c, state(late), lateCode), 409, "email-connection-expired");
        // The one that worked is still there.
        assertThat(ok(get(PATH, c)).path("address").asString()).isEqualTo("a@example.com");
        assertThat(ok(get(PATH, coordinator(other))).path("status").asString()).isEqualTo("none");
    }

    @Test
    void without_the_permission_to_send_or_with_a_wrong_code_it_is_not_connected() throws Exception {
        Group g = group(1);
        String c = coordinator(g);
        URI url = start(c, "google");
        assertThat(problem(complete(c, state(url), MAIL.consent(url, "a@example.com", "openid https://www.googleapis.com/auth/userinfo.email")),
                409, "email-connection-rejected").path("reason").asString()).isEqualTo("permission");
        // More than sending is not taken either.
        url = start(c, "google");
        assertThat(problem(complete(c, state(url), MAIL.consent(url, "a@example.com", scope("google") + " https://mail.google.com/")),
                409, "email-connection-rejected").path("reason").asString()).isEqualTo("permission");
        url = start(c, "microsoft");
        assertThat(problem(complete(c, state(url), "no-such-code"), 409, "email-connection-rejected").path("reason").asString()).isEqualTo("code");
        // The provider is down: the same connection can be finished later.
        url = start(c, "google");
        String code = MAIL.consent(url, "a@example.com", scope("google"));
        MAIL.fail(503, "{}", 1);
        problem(complete(c, state(url), code), 503, "email-provider-unavailable");
        ok(complete(c, state(url), code));
        problem(submit("POST", PATH + "/connect", c, "{\"provider\":\"other\"}"), 400, "invalid-request");
        problem(submit("POST", PATH + "/complete", c, "{}"), 400, "invalid-request");
    }

    @Test
    void disconnecting_deletes_the_credential_and_revokes_it() throws Exception {
        Group g = group(1);
        String c = coordinator(g);
        connect(g, "google");
        JsonNode none = ok(submit("DELETE", PATH, c, null));
        assertThat(none.path("status").asString()).isEqualTo("none");
        assertThat(none.path("address").isNull() || none.path("address").isMissingNode()).isTrue();
        assertThat(MAIL.revoked).hasSize(1);
        ok(submit("DELETE", PATH, c, null));
        notice(g);
        flow();
        assertThat(emails.to(email(g, 0))).hasSize(1);
        assertThat(emails.to(g.coordinator().email())).isEmpty();
        assertThat(all("select action from platform.audit where tenant_id = '" + g.id() + "' and data = 'group.email-account' order by action"))
                .containsExactly("connect", "disconnect");
    }

    @Test
    void only_the_group_coordination_manages_it_with_a_session_and_the_second_factor() throws Exception {
        Group g = group(1);
        String[][] all = {{"GET", PATH, null}, {"DELETE", PATH, null}, {"POST", PATH + "/connect", "{\"provider\":\"google\"}"},
                {"POST", PATH + "/complete", "{\"state\":\"a\",\"code\":\"b\"}"}};
        String oneFactor = Tokens.of(g.coordinator().subject(), sid());
        ok(submit("PUT", "/v1/session/context", oneFactor, "{\"groupId\":\"" + g.id() + "\"}"));
        for (String[] r : all) {
            assertThat(submit(r[0], r[1], null, r[2]).statusCode()).as(r[1]).isEqualTo(401);
            assertThat(submit(r[0], r[1], oneFactor, r[2]).statusCode()).as(r[1]).isEqualTo(403);
            for (Adult who : List.of(g.secretary(), g.cubsCoordinator(), g.families().get(0).mother())) {
                problem(submit(r[0], r[1], session(who, g.id()), r[2]), 403, "forbidden");
            }
        }
    }

    @Test
    void one_groups_mailbox_never_sends_anothers_email() throws Exception {
        Group a = group(1);
        Group b = group(1);
        String address = connect(a, "google");
        notice(b);
        flow();
        assertThat(from(address)).isEmpty();
        assertThat(emails.to(email(b, 0))).hasSize(1);
        ok(submit("DELETE", PATH, coordinator(b), null));
        assertThat(ok(get(PATH, coordinator(a))).path("status").asString()).isEqualTo("connected");
    }
}
