package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.access.api.Sessions;
import app.mikraal.access.api.NotLinkedToGroup;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.Tokens;
import java.net.http.HttpResponse;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** The active group comes from the server-side session, never from the request. */
class SessionAndContextTest extends IntegrationTest {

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
        sessions.setGroup(SeedData.accountId("ana"), sid, SeedData.group("brezo"));

        HttpResponse<String> r = get("/v1/test/context", token);
        assertThat(r.body()).contains("\"tenantId\":\"" + SeedData.group("brezo") + "\"");
    }

    @Test
    void sending_another_group_in_the_request_does_not_change_the_active_group() throws Exception {
        String sid = sid();
        String token = Tokens.of(SeedData.subject("carmen"), sid);
        get("/v1/test/context", token);
        sessions.setGroup(SeedData.accountId("carmen"), sid, SeedData.group("brezo"));
        UUID drago = SeedData.group("drago");

        HttpResponse<String> r = get("/v1/test/context?tenantId=" + drago + "&group=" + drago, token);
        assertThat(r.body()).contains("\"tenantId\":\"" + SeedData.group("brezo") + "\"").doesNotContain(drago.toString());
    }

    @Test
    void an_account_cannot_set_a_group_where_it_has_no_link() throws Exception {
        String sid = sid();
        get("/v1/test/context", Tokens.of(SeedData.subject("ana"), sid));
        assertThatThrownBy(() -> sessions.setGroup(SeedData.accountId("ana"), sid, SeedData.group("drago")))
                .isInstanceOf(NotLinkedToGroup.class);
    }

    @Test
    void an_account_cannot_set_another_accounts_session_group() throws Exception {
        String anaSid = sid();
        get("/v1/test/context", Tokens.of(SeedData.subject("ana"), anaSid));
        // Javier is also linked in Brezo, but the session is not his.
        assertThatThrownBy(() -> sessions.setGroup(SeedData.accountId("javier"), anaSid, SeedData.group("brezo")))
                .isInstanceOf(NotLinkedToGroup.class);
    }

    @Test
    void a_person_linked_to_two_groups_can_work_in_each() throws Exception {
        String sid = sid();
        String token = Tokens.of(SeedData.subject("carmen"), sid);
        get("/v1/test/context", token);
        sessions.setGroup(SeedData.accountId("carmen"), sid, SeedData.group("drago"));
        assertThat(get("/v1/test/context", token).body()).contains(SeedData.group("drago").toString());
        sessions.setGroup(SeedData.accountId("carmen"), sid, SeedData.group("brezo"));
        assertThat(get("/v1/test/context", token).body()).contains(SeedData.group("brezo").toString());
    }

    @Test
    void a_subject_without_mikraal_account_has_no_account_or_group() throws Exception {
        HttpResponse<String> r = get("/v1/test/context", Tokens.of(UUID.randomUUID().toString(), sid()));
        assertThat(r.statusCode()).isEqualTo(200);
        // Neither account nor group: only the request language, which does not depend on the session.
        assertThat(r.body()).isEqualTo("{\"language\":\"es-ES\"}");
    }
}
