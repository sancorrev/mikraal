package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.access.api.Sessions;
import app.mikraal.access.api.NotLinkedToGroup;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.Tokens;
import java.net.http.HttpResponse;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** The active group comes from the server-side session, never from the request. */
class SessionAndContextTest extends IntegrationTest {

    /** These come with a token in the header. */
    static final Optional<String> NO_WEB = Optional.empty();

    @Autowired
    Sessions sessions;

    @Test
    void without_a_chosen_group_the_request_carries_the_account_but_no_group() throws Exception {
        HttpResponse<String> r = get("/v1/test/context", Tokens.of(SeedData.subject("ana"), sid()));
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(r.body()).contains(SeedData.accountId("ana").toString()).doesNotContain("tenantId");
    }

    @Test
    void with_a_chosen_group_the_request_works_in_that_group() throws Exception {
        String sid = sid();
        String token = Tokens.of(SeedData.subject("ana"), sid);
        get("/v1/test/context", token);
        sessions.setGroup(SeedData.accountId("ana"), sid, NO_WEB, SeedData.group("brezo"));

        HttpResponse<String> r = get("/v1/test/context", token);
        assertThat(r.body()).contains("\"tenantId\":\"" + SeedData.group("brezo") + "\"");
    }

    @Test
    void sending_another_group_in_the_request_does_not_change_the_active_group() throws Exception {
        String sid = sid();
        String token = Tokens.of(SeedData.subject("carmen"), sid);
        get("/v1/test/context", token);
        sessions.setGroup(SeedData.accountId("carmen"), sid, NO_WEB, SeedData.group("brezo"));
        UUID drago = SeedData.group("drago");

        HttpResponse<String> r = get("/v1/test/context?tenantId=" + drago + "&group=" + drago, token);
        assertThat(r.body()).contains("\"tenantId\":\"" + SeedData.group("brezo") + "\"").doesNotContain(drago.toString());
    }

    @Test
    void an_account_cannot_set_a_group_where_it_has_no_link() throws Exception {
        String sid = sid();
        get("/v1/test/context", Tokens.of(SeedData.subject("ana"), sid));
        assertThatThrownBy(() -> sessions.setGroup(SeedData.accountId("ana"), sid, NO_WEB, SeedData.group("drago")))
                .isInstanceOf(NotLinkedToGroup.class);
    }

    @Test
    void an_account_cannot_set_another_accounts_session_group() throws Exception {
        String anaSid = sid();
        get("/v1/test/context", Tokens.of(SeedData.subject("ana"), anaSid));
        // Javier is also linked in Brezo, but the session is not his.
        assertThatThrownBy(() -> sessions.setGroup(SeedData.accountId("javier"), anaSid, NO_WEB, SeedData.group("brezo")))
                .isInstanceOf(NotLinkedToGroup.class);
    }

    @Test
    void a_person_linked_to_two_groups_can_work_in_each() throws Exception {
        String sid = sid();
        String token = Tokens.of(SeedData.subject("carmen"), sid);
        get("/v1/test/context", token);
        sessions.setGroup(SeedData.accountId("carmen"), sid, NO_WEB, SeedData.group("drago"));
        assertThat(get("/v1/test/context", token).body()).contains(SeedData.group("drago").toString());
        sessions.setGroup(SeedData.accountId("carmen"), sid, NO_WEB, SeedData.group("brezo"));
        assertThat(get("/v1/test/context", token).body()).contains(SeedData.group("brezo").toString());
    }

    @Test
    void a_subject_without_mikraal_account_has_no_account_or_group() throws Exception {
        HttpResponse<String> r = get("/v1/test/context", Tokens.of(UUID.randomUUID().toString(), sid()));
        assertThat(r.statusCode()).isEqualTo(200);
        // Neither account nor group: only the request language, which does not depend on the session.
        assertThat(r.body()).isEqualTo("{\"language\":\"es-ES\"}");
    }

    // --- One active group per web (S212) ---

    @Test
    void each_web_and_the_token_have_their_own_group() throws Exception {
        UUID carmen = SeedData.accountId("carmen");
        String subject = SeedData.subject("carmen"), sid = sid();
        Optional<String> family = Optional.of("family"), kraal = Optional.of("kraal");
        UUID brezo = SeedData.group("brezo"), drago = SeedData.group("drago");
        assertThat(sessions.resolve(subject, sid, family).tenantId()).isEmpty();

        sessions.setGroup(carmen, sid, family, brezo);
        assertThat(sessions.resolve(subject, sid, family).tenantId()).contains(brezo);
        assertThat(sessions.resolve(subject, sid, kraal).tenantId()).isEmpty();
        assertThat(sessions.resolve(subject, sid, NO_WEB).tenantId()).isEmpty();

        sessions.setGroup(carmen, sid, kraal, drago);
        sessions.setGroup(carmen, sid, NO_WEB, drago);
        assertThat(sessions.resolve(subject, sid, family).tenantId()).contains(brezo);
        sessions.setGroup(carmen, sid, family, drago);
        sessions.setGroup(carmen, sid, kraal, brezo);
        assertThat(sessions.resolve(subject, sid, family).tenantId()).contains(drago);
        assertThat(sessions.resolve(subject, sid, kraal).tenantId()).contains(brezo);
        assertThat(sessions.resolve(subject, sid, NO_WEB).tenantId()).contains(drago);
    }

    @Test
    void in_a_web_too_only_ones_own_session_open_and_in_a_group_one_is_in() throws Exception {
        String anaSid = sid();
        Optional<String> family = Optional.of("family");
        sessions.resolve(SeedData.subject("ana"), anaSid, family);
        assertThatThrownBy(() -> sessions.setGroup(SeedData.accountId("ana"), anaSid, family, SeedData.group("drago")))
                .isInstanceOf(NotLinkedToGroup.class);
        assertThatThrownBy(() -> sessions.setGroup(SeedData.accountId("javier"), anaSid, family, SeedData.group("brezo")))
                .isInstanceOf(NotLinkedToGroup.class);
        sessions.setGroup(SeedData.accountId("ana"), anaSid, family, SeedData.group("brezo"));
        sessions.close(SeedData.subject("ana"), anaSid);
        assertThat(sessions.resolve(SeedData.subject("ana"), anaSid, family).closed()).isTrue();
        assertThatThrownBy(() -> sessions.setGroup(SeedData.accountId("ana"), anaSid, family, SeedData.group("brezo")))
                .isInstanceOf(NotLinkedToGroup.class);
    }
}
