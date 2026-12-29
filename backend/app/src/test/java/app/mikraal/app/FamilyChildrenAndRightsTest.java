package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.TestSetup;
import app.mikraal.app.testing.Tokens;
import app.mikraal.groups.api.ComingOfAgeReview;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.TestDatabase;
import app.mikraal.platform.clock.AdjustableClock;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 03: invitations, children, guardian rights, holders aged 18 to 21 and the kraal roster.
 * Whatever changes data works with new families registered in the test, so the seed stays untouched.
 */
class FamilyChildrenAndRightsTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final String ALL = "[\"view\",\"documents\",\"sign\",\"pay\",\"notices\",\"pickup\"]";
    static final UUID BREZO = SeedData.group("brezo");
    static final UUID DRAGO = SeedData.group("drago");

    @Autowired
    Permissions permissions;

    @Autowired
    Clock clock;

    @Autowired
    TestSetup.RecordingEmail emails;

    @Autowired
    ComingOfAgeReview majorities;

    @AfterEach
    void resetClock() {
        ((AdjustableClock) clock).reset();
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    /** Family app request (with Mikraal-App). */
    HttpResponse<String> app(String method, String path, String token, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .method(method, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json))
                .header("Content-Type", "application/json").header("Mikraal-App", "1.0.0");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    /** Session of a seed person with the active group set. */
    String session(String key, UUID group, boolean secondFactor) throws Exception {
        String subject = SeedData.subject(key);
        String token = secondFactor ? Tokens.withSecondFactor(subject, sid()) : Tokens.of(subject, sid());
        set(token, group);
        return token;
    }

    void set(String token, UUID group) throws Exception {
        assertThat(submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + group + "\"}").statusCode()).isEqualTo(200);
    }

    /** New adult with a mikraal account and a verified email. */
    record Request(String subject, String email, String token) {
        String newSession() {
            return Tokens.with(subject, sid(), Map.of("email", email, "email_verified", true));
        }
    }

    Request newAccount() throws Exception {
        String subject = UUID.randomUUID().toString();
        String email = "fam-" + subject.substring(0, 8) + "@example.com";
        String token = Tokens.with(subject, sid(), Map.of("email", email, "email_verified", true));
        HttpResponse<String> r = submit("POST", "/v1/accounts", token,
                "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}");
        assertThat(r.statusCode()).isEqualTo(201);
        return new Request(subject, email, token);
    }

    record Family(UUID member, List<UUID> guardians) {
    }

    /** Manual registration by the secretary (Pablo) of a member with guardians, all with every right. */
    Family registration(String section, LocalDate birth, int guardians) throws Exception {
        UUID member = Ids.newId();
        List<UUID> ids = new ArrayList<>();
        StringBuilder t = new StringBuilder();
        for (int i = 0; i < guardians; i++) {
            UUID id = Ids.newId();
            ids.add(id);
            t.append(i == 0 ? "" : ",").append("{\"id\":\"").append(id).append("\",\"name\":\"Tutor").append(i)
                    .append("\",\"surnames\":\"Prueba Inventada\",\"relationship\":\"").append(i == 0 ? "mother" : "father")
                    .append("\",\"rights\":").append(ALL).append("}");
        }
        String body = "{\"id\":\"" + member + "\",\"name\":\"Alba\",\"surnames\":\"Prueba Inventada\",\"birthDate\":\""
                + birth + "\",\"sectionId\":\"" + SeedData.section("brezo", section) + "\",\"guardians\":[" + t + "]}";
        HttpResponse<String> r = submit("POST", "/v1/kraal/members", session("pablo", BREZO, true), body);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return new Family(member, ids);
    }

    UUID invite(UUID person, String email) throws Exception {
        UUID id = Ids.newId();
        HttpResponse<String> r = submit("POST", "/v1/kraal/invitations", session("pablo", BREZO, true),
                "{\"invitations\":[{\"id\":\"" + id + "\",\"personId\":\"" + person + "\",\"email\":\"" + email + "\"}]}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return id;
    }

    HttpResponse<String> accept(String token, UUID invitation) throws Exception {
        return submit("POST", "/v1/invitations/accept", token, "{\"invitationId\":\"" + invitation + "\"}");
    }

    UUID accountOf(String subject) throws Exception {
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "access_owner", "access_owner");
             Statement s = c.createStatement();
             ResultSet rs = s.executeQuery("select id from access.account where idp_subject = '" + subject + "'")) {
            rs.next();
            return rs.getObject(1, UUID.class);
        }
    }

    HttpResponse<String> rights(String token, UUID member, UUID guardian, String rights, String reason) throws Exception {
        return submit("PUT", "/v1/kraal/members/" + member + "/guardians/" + guardian + "/rights", token,
                "{\"rights\":" + rights + ",\"reason\":\"" + reason + "\"}");
    }

    static List<String> names(JsonNode list, String field) {
        List<String> r = new ArrayList<>();
        list.forEach(n -> r.add(n.path(field).asString()));
        return r;
    }

    // --- Children ----------------------------------------------------------------------------------------------

    @Test
    void ana_sees_lucia_and_mario_and_nobody_else_and_not_the_other_guardians_contact() throws Exception {
        String ana = session("ana", BREZO, false);
        JsonNode children = read(app("GET", "/v1/family/children", ana, null)).path("children");
        assertThat(names(children, "name")).containsExactly("Lucía", "Mario");
        assertThat(children.get(0).path("myRights").toString()).isEqualTo(ALL);

        HttpResponse<String> r = app("GET", "/v1/family/children/" + SeedData.person("brezo", "lucia"), ana, null);
        assertThat(r.statusCode()).isEqualTo(200);
        JsonNode details = read(r);
        assertThat(details.path("section").path("type").asString()).isEqualTo("troop");
        assertThat(details.path("inGroupSince").asString()).isEqualTo("2026–27");
        assertThat(details.path("adult").asBoolean()).isFalse();
        assertThat(names(details.path("guardians"), "name")).containsExactly("Ana", "Javier");
        assertThat(names(details.path("authorizedToPickUp"), "name")).containsExactly("Ana", "Javier");
        // Never another guardian's contact: neither email nor phone.
        assertThat(r.body()).doesNotContain("@example.com").doesNotContain("phone").doesNotContain("email");
    }

    @Test
    void asking_for_another_familys_or_groups_child_responds_like_a_missing_one() throws Exception {
        String ana = session("ana", BREZO, false);
        JsonNode hugo = problem(app("GET", "/v1/family/children/" + SeedData.person("brezo", "hugo"), ana, null), 404, "not-found");
        JsonNode noa = problem(app("GET", "/v1/family/children/" + SeedData.person("drago", "noa"), ana, null), 404, "not-found");
        JsonNode nobody = problem(app("GET", "/v1/family/children/" + UUID.randomUUID(), ana, null), 404, "not-found");
        assertThat(hugo.toString()).isEqualTo(nobody.toString().replace(nobody.path("instance").asString(), hugo.path("instance").asString()));
        assertThat(noa.path("code")).isEqualTo(nobody.path("code"));
        // Iván (Drago) sees nothing of Brezo.
        String ivan = session("ivan", DRAGO, false);
        assertThat(names(read(app("GET", "/v1/family/children", ivan, null)).path("children"), "name")).containsExactly("Noa");
        problem(app("GET", "/v1/family/children/" + SeedData.person("brezo", "lucia"), ivan, null), 404, "not-found");
        // Without a session, nothing; without an active group, nothing either.
        problem(app("GET", "/v1/family/children", null, null), 401, "unauthenticated");
        problem(app("GET", "/v1/family/children", Tokens.of(SeedData.subject("ana"), sid()), null), 409, "no-active-group");
    }

    @Test
    void family_in_brezo_and_scouter_in_drago_switches_context_without_mixing_anything() throws Exception {
        String subject = SeedData.subject("carmen");
        String token = Tokens.withSecondFactor(subject, sid());
        set(token, BREZO);
        assertThat(names(read(app("GET", "/v1/family/children", token, null)).path("children"), "name")).containsExactly("Hugo");
        problem(get("/v1/kraal/members", token), 403, "forbidden");
        set(token, DRAGO);
        assertThat(read(app("GET", "/v1/family/children", token, null)).path("children").size()).isZero();
        JsonNode roster = read(get("/v1/kraal/members", token)).path("members");
        // Scouter of Drago's cub pack: only Drago's cub pack.
        assertThat(names(roster, "name")).containsExactly("Noa");
        problem(get("/v1/kraal/members/" + SeedData.person("brezo", "hugo"), token), 404, "not-found");
    }

    // --- Invitations, rights and permissions ---------------------------------------------------------------------

    @Test
    void a_new_family_accepts_its_invitation_and_the_coordinator_removes_rights_immediately() throws Exception {
        Family f = registration("troop", LocalDate.of(2013, 4, 2), 2);
        Request mother = newAccount();
        Request father = newAccount();
        Request other = newAccount();
        UUID invMother = invite(f.guardians().get(0), mother.email().toUpperCase());
        UUID invFather = invite(f.guardians().get(1), father.email());

        // The invitation shows up on its own when signing in with that email, with the group and the children it links.
        JsonNode pending = read(get("/v1/invitations", mother.token())).path("invitations");
        assertThat(names(pending, "id")).contains(invMother.toString());
        JsonNode p = pending.get(names(pending, "id").indexOf(invMother.toString()));
        assertThat(p.path("groupName").asString()).isEqualTo("Grupo Scout Brezo 214");
        assertThat(p.path("type").asString()).isEqualTo("guardian");
        assertThat(names(p.path("people"), "personId")).containsExactly(f.member().toString());
        assertThat(read(get("/v1/invitations", other.token())).path("invitations").size()).isZero();
        // Without a verified email they are neither visible nor acceptable.
        String unverified = Tokens.with(mother.subject(), sid(), Map.of("email", mother.email(), "email_verified", false));
        problem(get("/v1/invitations", unverified), 403, "email-not-verified");
        problem(accept(unverified, invMother), 403, "email-not-verified");

        // Opened with another email: it does not link and explains why, without saying which email.
        JsonNode ofOther = problem(accept(other.token(), invMother), 403, "invitation-for-another-email");
        assertThat(ofOther.toString()).doesNotContain(mother.email());
        problem(accept(other.token(), UUID.randomUUID()), 404, "not-found");

        HttpResponse<String> ok = accept(mother.token(), invMother);
        assertThat(ok.statusCode()).as(ok.body()).isEqualTo(200);
        assertThat(read(ok).path("groupId").asString()).isEqualTo(BREZO.toString());
        problem(accept(mother.token(), invMother), 409, "invitation-used");
        assertThat(accept(father.token(), invFather).statusCode()).isEqualTo(200);

        // Now in the group: she sees her daughter, and only her.
        String sMother = mother.newSession();
        set(sMother, BREZO);
        assertThat(names(read(app("GET", "/v1/family/children", sMother, null)).path("children"), "id"))
                .containsExactly(f.member().toString());
        // The link created by the access consumer is only for Brezo: Drago stays closed.
        problem(submit("PUT", "/v1/session/context", sMother, "{\"groupId\":\"" + DRAGO + "\"}"), 403, "not-linked-to-group");
        assertThat(permissions.can(accountOf(mother.subject()), Relations.CAN_VIEW,
                FgaObject.member(SeedData.person("drago", "noa")))).isFalse();
        String sFather = father.newSession();
        set(sFather, BREZO);
        assertThat(app("GET", "/v1/family/children/" + f.member(), sFather, null).statusCode()).isEqualTo(200);

        // Permissions over rights: neither the section coordinator, nor the secretary, nor another group.
        problem(rights(session("irene", BREZO, true), f.member(), f.guardians().get(1), "[]", "Custodia"), 403, "forbidden");
        problem(rights(session("pablo", BREZO, true), f.member(), f.guardians().get(1), "[]", "Custodia"), 403, "forbidden");
        problem(rights(session("tomas", DRAGO, true), f.member(), f.guardians().get(1), "[]", "Custodia"), 404, "not-found");
        problem(rights(session("marta", BREZO, true), f.member(), f.guardians().get(1), "[\"volar\"]", "Custodia"), 400, "invalid-request");
        problem(submit("PUT", "/v1/kraal/members/" + f.member() + "/guardians/" + f.guardians().get(1) + "/rights",
                session("marta", BREZO, true), "{\"rights\":[]}"), 400, "invalid-request");

        // The coordinator removes "view" from the father: he sees the name and section, and the server rejects the record.
        String marta = session("marta", BREZO, true);
        HttpResponse<String> change = rights(marta, f.member(), f.guardians().get(1),
                "[\"documents\",\"pay\",\"notices\"]", "Custody ruling 12/2026");
        assertThat(change.statusCode()).as(change.body()).isEqualTo(200);
        UUID fatherAccount = accountOf(father.subject());
        // Coming back, the operation is no longer allowed: no open window, even if the screen was still open.
        assertThat(permissions.can(fatherAccount, Relations.CAN_VIEW, FgaObject.member(f.member()))).isFalse();
        assertThat(permissions.can(fatherAccount, Relations.CAN_SIGN, FgaObject.member(f.member()))).isFalse();
        assertThat(permissions.can(fatherAccount, Relations.CAN_PAY, FgaObject.member(f.member()))).isTrue();
        JsonNode list = read(app("GET", "/v1/family/children", sFather, null)).path("children");
        assertThat(list.get(0).path("section").path("type").asString()).isEqualTo("troop");
        assertThat(list.get(0).path("myRights").toString()).isEqualTo("[\"documents\",\"pay\",\"notices\"]");
        JsonNode withoutView = problem(app("GET", "/v1/family/children/" + f.member(), sFather, null), 403, "missing-right");
        assertThat(withoutView.path("right").asString()).isEqualTo("view");

        // Who, when, before, after and reason are kept.
        JsonNode details = read(change);
        JsonNode last = details.path("rightsHistory").get(0);
        assertThat(last.path("guardianId").asString()).isEqualTo(f.guardians().get(1).toString());
        assertThat(last.path("before").toString()).isEqualTo(ALL);
        assertThat(last.path("after").toString()).isEqualTo("[\"documents\",\"pay\",\"notices\"]");
        assertThat(last.path("reason").asString()).isEqualTo("Custody ruling 12/2026");
        assertThat(last.path("origin").asString()).isEqualTo("coordinator");
        assertThat(last.path("byAccountId").asString()).isEqualTo(SeedData.accountId("marta").toString());
        assertThat(last.path("in").isMissingNode()).isFalse();
        assertThat(names(details.path("guardians"), "appState")).containsOnly("active");

        // The event carries no names, emails or reason.
        {
            assertThat(outbox("select string_agg(type || ' ' || envelope::text, ' ') from groups.outbox where type in "
                    + "('groups.guardian-rights-changed.v1','groups.guardian-linked.v1') and envelope::text like '%" + f.member() + "%'")).contains("groups.guardian-linked.v1").contains("groups.guardian-rights-changed.v1")
                    .doesNotContain("Guardian0").doesNotContain("@example.com").doesNotContain("Sentencia").doesNotContain("Alba");
        }

        // Once linked, they cannot be invited again.
        problem(submit("POST", "/v1/kraal/invitations", session("pablo", BREZO, true), "{\"invitations\":[{\"id\":\""
                + Ids.newId() + "\",\"personId\":\"" + f.guardians().get(0) + "\",\"email\":\"x@example.com\"}]}"), 409, "conflict");
    }

    @Test
    void the_invitation_email_opens_that_invitation_in_the_families_app_and_says_nothing_about_the_child() throws Exception {
        Family f = registration("cubs", LocalDate.of(2017, 5, 3), 1);
        Request guardian = newAccount();
        UUID id = invite(f.guardians().get(0), guardian.email());
        assertThat(emails.to(guardian.email())).singleElement().satisfies(e -> {
            assertThat(e.text().lines()).contains("http://localhost:3000/invitaciones/" + id);
            assertThat(e.text()).contains("Grupo Scout Brezo 214").doesNotContain("mikraal://").doesNotContain("Alba")
                    .doesNotContain("Prueba Inventada").doesNotContain("{");
        });
    }

    @Test
    void a_cancelled_expired_or_rejected_invitation_does_not_link() throws Exception {
        Family f = registration("cubs", LocalDate.of(2017, 1, 9), 1);
        Request guardian = newAccount();
        UUID guardianId = f.guardians().get(0);

        UUID first = invite(guardianId, guardian.email());
        // Resending cancels the pending one.
        UUID second = invite(guardianId, guardian.email());
        problem(accept(guardian.token(), first), 410, "invitation-cancelled");
        // Cancelling by hand: only the secretary or the group coordinator.
        problem(submit("DELETE", "/v1/kraal/invitations/" + second, session("irene", BREZO, true), null), 403, "forbidden");
        problem(submit("DELETE", "/v1/kraal/invitations/" + second, session("tomas", DRAGO, true), null), 404, "not-found");
        assertThat(submit("DELETE", "/v1/kraal/invitations/" + second, session("marta", BREZO, true), null).statusCode()).isEqualTo(204);
        problem(accept(guardian.token(), second), 410, "invitation-cancelled");

        // It expires after 14 days.
        UUID third = invite(guardianId, guardian.email());
        ((AdjustableClock) clock).set(clock.instant().plus(Duration.ofDays(15)));
        problem(accept(guardian.token(), third), 410, "invitation-expired");
        ((AdjustableClock) clock).reset();

        // "They are not my children": it does not link and the secretary sees it.
        UUID fourth = invite(guardianId, guardian.email());
        assertThat(submit("POST", "/v1/invitations/reject", guardian.token(), "{\"invitationId\":\"" + fourth + "\"}").statusCode())
                .isEqualTo(204);
        problem(accept(guardian.token(), fourth), 409, "invitation-used");
        JsonNode details = read(get("/v1/kraal/members/" + f.member(), session("pablo", BREZO, true)));
        assertThat(details.path("guardians").get(0).path("appState").asString()).isEqualTo("invitation-rejected");
        assertThat(details.path("invitations").get(0).path("status").asString()).isEqualTo("rejected");
        String sGuardian = guardian.newSession();
        problem(submit("PUT", "/v1/session/context", sGuardian, "{\"groupId\":\"" + BREZO + "\"}"), 403, "not-linked-to-group");

        // Inviting requires permission: neither the section coordinator nor a family.
        problem(submit("POST", "/v1/kraal/invitations", session("irene", BREZO, true), "{\"invitations\":[{\"id\":\""
                + Ids.newId() + "\",\"personId\":\"" + guardianId + "\",\"email\":\"x@example.com\"}]}"), 403, "forbidden");
        problem(submit("POST", "/v1/kraal/invitations", session("tomas", DRAGO, true), "{\"invitations\":[{\"id\":\""
                + Ids.newId() + "\",\"personId\":\"" + guardianId + "\",\"email\":\"x@example.com\"}]}"), 404, "not-found");
        problem(submit("POST", "/v1/kraal/invitations", session("pablo", BREZO, true), "{\"invitations\":[{\"id\":\""
                + Ids.newId() + "\",\"personId\":\"" + guardianId + "\",\"email\":\"not-an-email\"}]}"), 400, "invalid-request");
        problem(submit("POST", "/v1/kraal/invitations", null, "{\"invitations\":[]}"), 401, "unauthenticated");
    }

    // --- From 18 to 21 ------------------------------------------------------------------------------------

    @Test
    void on_her_18th_birthday_she_can_be_holder_guardians_stay_and_then_she_decides() throws Exception {
        ZoneId madrid = ZoneId.of("Europe/Madrid");
        LocalDate today = LocalDate.now(madrid);
        Family f = registration("rovers", today.minusYears(18).plusDays(1), 1);
        Request mother = newAccount();
        Request she = newAccount();
        assertThat(accept(mother.token(), invite(f.guardians().get(0), mother.email())).statusCode()).isEqualTo(200);
        UUID herInvitation = invite(f.member(), she.email());
        UUID motherAccount = accountOf(mother.subject());

        // The day before she still cannot, and coming of age is not published.
        problem(accept(she.token(), herInvitation), 409, "not-yet-adult");
        majorities.review();
        assertThat(publishedComingOfAge(f.member())).isZero();

        // The day she turns 18 (group time).
        ((AdjustableClock) clock).set(today.plusDays(1).atTime(0, 5).atZone(madrid).toInstant());
        assertThat(majorities.review()).isGreaterThanOrEqualTo(1);
        assertThat(majorities.review()).isZero();
        assertThat(publishedComingOfAge(f.member())).isEqualTo(1);
        // Her guardians can still do the same as the day before.
        assertThat(permissions.can(motherAccount, Relations.CAN_SIGN, FgaObject.member(f.member()))).isTrue();
        HttpResponse<String> ok = accept(she.token(), herInvitation);
        assertThat(ok.statusCode()).as(ok.body()).isEqualTo(200);
        assertThat(read(ok).path("type").asString()).isEqualTo("holder");
        assertThat(permissions.can(motherAccount, Relations.CAN_SIGN, FgaObject.member(f.member()))).isTrue();

        // "My record" and who can act for her.
        String sHer = she.newSession();
        set(sHer, BREZO);
        JsonNode mine = read(app("GET", "/v1/family/me/record", sHer, null));
        assertThat(mine.path("id").asString()).isEqualTo(f.member().toString());
        assertThat(mine.path("authorizations").get(0).path("rights").toString()).isEqualTo(ALL);
        assertThat(mine.path("authorizations").get(0).has("confirmedAt")).isFalse();
        JsonNode ofMother = read(app("GET", "/v1/family/children/" + f.member(), motherSession(mother), null));
        assertThat(ofMother.path("adult").asBoolean()).isTrue();
        assertThat(ofMother.path("managedByHolder").asBoolean()).isTrue();

        // She removes "sign" from her mother: her mother's next attempt is rejected and the coordinator cannot give it back.
        HttpResponse<String> withdraws = app("PUT", "/v1/family/me/authorizations/" + f.guardians().get(0), sHer,
                "{\"rights\":[\"view\",\"documents\",\"pay\",\"notices\",\"pickup\"]}");
        assertThat(withdraws.statusCode()).as(withdraws.body()).isEqualTo(200);
        assertThat(read(withdraws).path("authorizations").get(0).has("confirmedAt")).isTrue();
        assertThat(permissions.can(motherAccount, Relations.CAN_SIGN, FgaObject.member(f.member()))).isFalse();
        assertThat(permissions.can(motherAccount, Relations.CAN_VIEW, FgaObject.member(f.member()))).isTrue();
        problem(rights(session("marta", BREZO, true), f.member(), f.guardians().get(0), ALL, "Mother's request"),
                409, "rights-decided-by-holder");
        JsonNode kraal = read(get("/v1/kraal/members/" + f.member(), session("pablo", BREZO, true)));
        assertThat(kraal.path("holder").path("appState").asString()).isEqualTo("active");
        assertThat(kraal.path("holder").path("confirmed").asBoolean()).isTrue();
        assertThat(kraal.path("guardians").get(0).path("holderDecides").asBoolean()).isTrue();

        // Only the holder changes their authorizations: her mother is holder of nothing.
        problem(app("PUT", "/v1/family/me/authorizations/" + f.guardians().get(0), motherSession(mother), "{\"rights\":[]}"),
                404, "not-a-holder");
        problem(app("PUT", "/v1/family/me/authorizations/" + UUID.randomUUID(), sHer, "{\"rights\":[]}"), 404, "not-found");
        problem(app("GET", "/v1/family/me/record", motherSession(mother), null), 404, "not-a-holder");
    }

    @Test
    void with_round_age_18_but_real_age_17_cannot_be_holder_yet() throws Exception {
        // Born in December 2008: in September 2026 his round age is 18, but he is 17.
        ((AdjustableClock) clock).set(LocalDate.of(2026, 9, 15).atTime(12, 0).atZone(ZoneId.of("Europe/Madrid")).toInstant());
        Family f = registration("rovers", LocalDate.of(2008, 12, 20), 1);
        Request adultless = newAccount();
        problem(accept(adultless.token(), invite(f.member(), adultless.email())), 409, "not-yet-adult");
        assertThat(read(get("/v1/kraal/members/" + f.member(), session("pablo", BREZO, true))).path("adult").asBoolean())
                .isFalse();
    }

    @Test
    void a_19_year_old_without_account_is_managed_from_the_family_app() throws Exception {
        Family f = registration("rovers", LocalDate.now(ZoneId.of("Europe/Madrid")).minusYears(19), 1);
        Request mother = newAccount();
        assertThat(accept(mother.token(), invite(f.guardians().get(0), mother.email())).statusCode()).isEqualTo(200);
        JsonNode details = read(app("GET", "/v1/family/children/" + f.member(), motherSession(mother), null));
        assertThat(details.path("adult").asBoolean()).isTrue();
        assertThat(details.path("managedByHolder").asBoolean()).isFalse();
        assertThat(details.path("myRights").toString()).isEqualTo(ALL);
        // And the coordinator keeps setting the rights while he is not a holder.
        assertThat(rights(session("marta", BREZO, true), f.member(), f.guardians().get(0), ALL, "Review").statusCode()).isEqualTo(200);
    }

    @Test
    void sofia_seed_holder_sees_her_record_and_who_acts_for_her() throws Exception {
        JsonNode mine = read(app("GET", "/v1/family/me/record", session("sofia", BREZO, false), null));
        assertThat(mine.path("name").asString()).isEqualTo("Sofía");
        assertThat(names(mine.path("authorizations"), "name")).containsExactly("Pilar");
        problem(app("GET", "/v1/family/me/record", session("ana", BREZO, false), null), 404, "not-a-holder");
    }

    // --- Kraal roster -------------------------------------------------------------------------------------

    @Test
    void each_kraal_person_sees_only_their_sections_and_the_secretary_everything() throws Exception {
        JsonNode all = read(get("/v1/kraal/members", session("pablo", BREZO, true))).path("members");
        assertThat(names(all, "name")).contains("Lucía", "Mario", "Sofía", "Daniel", "Hugo").doesNotContain("Noa", "Aday");
        JsonNode troop = read(get("/v1/kraal/members", session("irene", BREZO, true))).path("members");
        assertThat(names(troop, "name")).contains("Lucía").doesNotContain("Mario", "Sofía", "Hugo");
        troop.forEach(e -> assertThat(e.path("section").path("type").asString()).isEqualTo("troop"));
        assertThat(read(get("/v1/kraal/members", session("raul", BREZO, true))).path("members").size()).isEqualTo(troop.size());
        // The troop coordinator cannot open the record of a cub pack member (or one from another group).
        problem(get("/v1/kraal/members/" + SeedData.person("brezo", "mario"), session("irene", BREZO, true)), 404, "not-found");
        assertThat(get("/v1/kraal/members/" + SeedData.person("brezo", "lucia"), session("irene", BREZO, true)).statusCode())
                .isEqualTo(200);
        problem(get("/v1/kraal/members/" + SeedData.person("drago", "noa"), session("marta", BREZO, true)), 404, "not-found");
        // A section they cannot see, or from another group, gives an empty list.
        assertThat(read(get("/v1/kraal/members?section=" + SeedData.section("brezo", "cubs"), session("irene", BREZO, true)))
                .path("members").size()).isZero();
        assertThat(read(get("/v1/kraal/members?section=" + SeedData.section("drago", "cubs"), session("pablo", BREZO, true)))
                .path("members").size()).isZero();
        // Search and adults, with their app status and whether they confirmed who acts for them.
        assertThat(names(read(get("/v1/kraal/members?q=LUC", session("pablo", BREZO, true))).path("members"), "name"))
                .containsExactly("Lucía");
        JsonNode adults = read(get("/v1/kraal/members?adults=true", session("pablo", BREZO, true))).path("members");
        assertThat(names(adults, "name")).contains("Sofía").doesNotContain("Daniel", "Lucía");
        JsonNode sofia = adults.get(names(adults, "name").indexOf("Sofía"));
        assertThat(sofia.path("holder").path("appState").asString()).isEqualTo("active");
        assertThat(sofia.path("guardians").get(0).path("appState").asString()).isEqualTo("invitation-sent");
        // Without second factor or session, nothing; a family neither.
        problem(get("/v1/kraal/members", session("ana", BREZO, false)), 403, "second-factor-required");
        problem(get("/v1/kraal/members", null), 401, "unauthenticated");
        problem(get("/v1/kraal/members", session("ana", BREZO, true)), 403, "forbidden");
    }

    @Test
    void the_record_gives_the_addresses_and_the_custody_reasons_only_to_whoever_manages_them() throws Exception {
        Family f = registration("troop", LocalDate.of(2013, 9, 4), 2);
        String email = "fam-" + f.member().toString().substring(24) + "@example.com";
        String reason = "Made-up custody ruling 7/2026";
        invite(f.guardians().get(0), email);
        HttpResponse<String> changed = rights(session("marta", BREZO, true), f.member(), f.guardians().get(1), "[\"notices\"]", reason);
        assertThat(read(changed).path("rightsHistory").get(0).path("reason").asString()).isEqualTo(reason);
        String path = "/v1/kraal/members/" + f.member();

        // The group coordination manages both.
        JsonNode marta = read(get(path, session("marta", BREZO, true)));
        assertThat(names(marta.path("invitations"), "email")).containsExactly(email);
        assertThat(names(marta.path("rightsHistory"), "reason")).contains(reason);
        // The secretary invites, but does not change rights.
        HttpResponse<String> pablo = get(path, session("pablo", BREZO, true));
        assertThat(names(read(pablo).path("invitations"), "email")).containsExactly(email);
        assertThat(read(pablo).has("rightsHistory")).isFalse();
        assertThat(pablo.body()).doesNotContain(reason);
        // The section coordination and the scouters: who the guardians are, what each one can do and whether they use the app.
        for (String who : List.of("irene", "raul")) {
            HttpResponse<String> r = get(path, session(who, BREZO, true));
            assertThat(r.statusCode()).as(who).isEqualTo(200);
            JsonNode record = read(r);
            assertThat(record.has("invitations")).as(who).isFalse();
            assertThat(record.has("rightsHistory")).as(who).isFalse();
            assertThat(r.body()).as(who).doesNotContain(email).doesNotContain(reason);
            assertThat(names(record.path("guardians"), "appState")).as(who).containsExactly("invitation-sent", "not-invited");
            assertThat(record.path("guardians").get(1).path("rights").toString()).as(who).isEqualTo("[\"notices\"]");
        }
        // Another group's coordination manages its own families, not these.
        String tomas = session("tomas", DRAGO, true);
        problem(get(path, tomas), 404, "not-found");
        String noa = "/v1/kraal/members/" + SeedData.person("drago", "noa");
        assertThat(read(get(noa, tomas)).has("rightsHistory")).isTrue();
        JsonNode scouter = read(get(noa, session("carmen", DRAGO, true)));
        assertThat(scouter.path("name").asString()).isEqualTo("Noa");
        assertThat(scouter.has("invitations") || scouter.has("rightsHistory")).isFalse();
    }

    @Test
    void manual_registration_is_for_secretary_or_coordinator_and_idempotent() throws Exception {
        String body = "{\"id\":\"" + Ids.newId() + "\",\"name\":\"Leo\",\"surnames\":\"Prueba Inventada\",\"birthDate\":\"2019-02-02\","
                + "\"sectionId\":\"" + SeedData.section("brezo", "beavers") + "\",\"guardians\":[]}";
        problem(submit("POST", "/v1/kraal/members", session("irene", BREZO, true), body), 403, "forbidden");
        problem(submit("POST", "/v1/kraal/members", session("tomas", DRAGO, true), body.replace(
                SeedData.section("brezo", "beavers").toString(), SeedData.section("brezo", "beavers").toString())), 404, "not-found");
        HttpResponse<String> a = submit("POST", "/v1/kraal/members", session("marta", BREZO, true), body);
        HttpResponse<String> b = submit("POST", "/v1/kraal/members", session("marta", BREZO, true), body);
        assertThat(a.statusCode()).as(a.body()).isEqualTo(200);
        assertThat(read(b).path("id")).isEqualTo(read(a).path("id"));
        assertThat(read(a).path("section").path("type").asString()).isEqualTo("beavers");
        problem(submit("POST", "/v1/kraal/members", session("marta", BREZO, true), "{\"id\":\"" + Ids.newId() + "\"}"),
                400, "invalid-request");
    }

    @Test
    void concurrent_retries_of_registration_and_invitations_give_no_server_errors() throws Exception {
        String pablo = session("pablo", BREZO, true);
        UUID id = Ids.newId();
        String body = "{\"id\":\"" + id + "\",\"name\":\"Iris\",\"surnames\":\"Prueba Inventada\",\"birthDate\":\"2016-06-06\","
                + "\"sectionId\":\"" + SeedData.section("brezo", "cubs") + "\",\"guardians\":[{\"id\":\"" + Ids.newId()
                + "\",\"name\":\"Tutor\",\"surnames\":\"Prueba Inventada\",\"rights\":" + ALL + "}]}";
        List<java.util.concurrent.CompletableFuture<HttpResponse<String>>> registrations = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            registrations.add(java.util.concurrent.CompletableFuture.supplyAsync(() -> {
                try {
                    return submit("POST", "/v1/kraal/members", pablo, body);
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }));
        }
        for (var a : registrations) {
            assertThat(a.get().statusCode()).as(a.get().body()).isEqualTo(200);
        }
        UUID guardian = UUID.fromString(read(registrations.get(0).get()).path("guardians").get(0).path("personId").asString());
        List<java.util.concurrent.CompletableFuture<HttpResponse<String>>> invitations = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            String batch = "{\"invitations\":[{\"id\":\"" + Ids.newId() + "\",\"personId\":\"" + guardian + "\",\"email\":\"t" + i + "@example.com\"}]}";
            invitations.add(java.util.concurrent.CompletableFuture.supplyAsync(() -> {
                try {
                    return submit("POST", "/v1/kraal/invitations", pablo, batch);
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }));
        }
        for (var a : invitations) {
            assertThat(a.get().statusCode()).as(a.get().body()).isEqualTo(200);
        }
        JsonNode details = read(get("/v1/kraal/members/" + id, pablo));
        assertThat(names(details.path("invitations"), "status")).containsOnly("submitted", "cancelled")
                .filteredOn("submitted"::equals).hasSize(1);
    }

    // --- Helpers for this test -------------------------------------------------------------------------------

    String motherSession(Request mother) throws Exception {
        String s = mother.newSession();
        set(s, BREZO);
        return s;
    }

    int publishedComingOfAge(UUID person) throws Exception {
        return Integer.parseInt(outbox("select count(*) from groups.outbox where type = 'groups.member-came-of-age.v1' "
                + "and envelope::text like '%" + person + "%'"));
    }

    /** Single-value query on the groups outbox, with Brezo's group set (RLS is forced). */
    String outbox(String sql) throws Exception {
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "groups_owner", "groups_owner");
             Statement s = c.createStatement()) {
            s.execute("select set_config('app.tenant_id', '" + BREZO + "', false)");
            try (ResultSet rs = s.executeQuery(sql)) {
                rs.next();
                return rs.getString(1);
            }
        }
    }
}
