package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import app.mikraal.access.api.AccountDeletion;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Tuple;
import app.mikraal.access.api.FgaObject;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.SyntheticGroups.Adult;
import app.mikraal.app.testing.SyntheticGroups.Family;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.app.testing.TestSetup;
import app.mikraal.app.testing.Tokens;
import app.mikraal.groups.api.DataExports;
import app.mikraal.groups.api.RightsRequests;
import app.mikraal.groups.api.RoundTurnover;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.PersonalDataInventory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import tools.jackson.databind.JsonNode;

/** Package 14: the copy of one's data, deleting the account, and asking to leave the group or have the data deleted. */
@ExtendWith(OutputCaptureExtension.class)
class DataRightsTest extends PaymentFlowTest {

    static final String EXPORTS = "/v1/family/data-exports";
    static final String REQUESTS = "/v1/family/rights-requests";
    static final String INBOX = "/v1/kraal/rights-requests";
    static final String DELETION = "/v1/accounts/me/deletion";

    @Autowired
    DataExports exports;
    @Autowired
    RightsRequests rights;
    @Autowired
    AccountDeletion deletion;
    @Autowired
    RoundTurnover turnover;
    @Autowired
    FileStore store;
    @Autowired
    TestSetup.TestEraser eraser;
    @Autowired
    TestSetup.FakeProvider provider;

    @AfterEach
    void nothingFails() {
        eraser.fail = false;
        provider.fail = false;
    }

    // --- Helpers ---

    static String body(UUID id, UUID member) {
        return "{\"id\":\"" + id + "\"" + (member == null ? "" : ",\"memberId\":\"" + member + "\"") + "}";
    }

    UUID askCopy(String token, UUID member) throws Exception {
        UUID id = Ids.newId();
        HttpResponse<String> r = app("POST", EXPORTS, token, body(id, member));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(202);
        assertThat(read(r).path("status").asString()).isEqualTo("preparing");
        return id;
    }

    HttpResponse<String> open(String token, UUID id) throws Exception {
        return app("GET", EXPORTS + "/" + id + "/content", token, null);
    }

    Map<String, byte[]> copy(String token, UUID id) throws Exception {
        HttpResponse<byte[]> r = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + EXPORTS + "/" + id + "/content"))
                .header("Authorization", "Bearer " + token).header("Mikraal-App", "1.0.0").GET().build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(r.headers().firstValue("Cache-Control")).hasValue("no-store");
        assertThat(r.headers().firstValue("Content-Type")).hasValue("application/zip");
        Map<String, byte[]> files = new TreeMap<>();
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(r.body()))) {
            for (ZipEntry e; (e = zip.getNextEntry()) != null; ) {
                files.put(e.getName(), zip.readAllBytes());
            }
        }
        return files;
    }

    static JsonNode sections(Map<String, byte[]> files) {
        return JSON.readTree(files.get("tus-datos.json")).path("sections");
    }

    static Set<String> names(JsonNode node) {
        return new TreeSet<>(node.propertyNames());
    }

    UUID request(String token, UUID member, String kind) throws Exception {
        UUID id = Ids.newId();
        JsonNode r = ok(app("POST", REQUESTS, token, ask(id, member, kind)));
        assertThat(r.path("status").asString()).isEqualTo("submitted");
        return id;
    }

    static String ask(UUID id, UUID member, String kind) {
        return "{\"id\":\"" + id + "\",\"memberId\":\"" + member + "\",\"kind\":\"" + kind + "\"}";
    }

    String secretary(Group g) throws Exception {
        return session(g.secretary(), g.id());
    }

    HttpResponse<String> accept(String token, UUID id, LocalDate lastDay) throws Exception {
        return submit("POST", INBOX + "/" + id + "/accept", token, lastDay == null ? "{}" : "{\"lastDay\":\"" + lastDay + "\"}");
    }

    String requestStatus(Group g, UUID id) throws Exception {
        return sql(g.id(), "select status from groups.rights_request where id = '" + id + "'");
    }

    /** A family with something in every module: health, a payment with its receipt, an activity, a notice and a phone. */
    void used(Group g, Family f, String token) throws Exception {
        UUID health = sendHealth(token, f.moves());
        ok(submit("POST", "/v1/kraal/health-change-requests/" + health + "/approve", session(g.cubsCoordinator(), g.id()), null));
        sendHealth(token, f.stays());
        UUID payment = asked(g, f.moves(), "Camiseta inventada", 1500, in(10));
        UUID proof = proof(token, payment);
        ok(verify(treasurer(g), payment, proof));
        asked(g, f.stays(), "Pañoleta inventada", 700, in(10));
        UUID activity = id(outing(g, ""));
        ok(signUp(token, activity, f.moves(), f.stays()));
        phone(token);
        ok(get("/v1/kraal/members/" + f.moves() + "/health", session(g.cubsCoordinator(), g.id())));
        flow();
    }

    static <T> T in(Group g, java.util.function.Supplier<T> action) {
        return CurrentContext.with(Context.ofAccount(g.secretary().account(), g.id()), action);
    }

    static String one(String sql) throws Exception {
        List<String> r = all(sql);
        return r.isEmpty() ? null : r.get(0);
    }

    // --- The copy ---

    @Test
    void the_copy_has_everything_of_the_family_and_nothing_of_anybody_else(CapturedOutput output) throws Exception {
        Group g = paying(2);
        Family f = g.families().get(0);
        Family other = g.families().get(1);
        String token = mother(g, 0);
        used(g, f, token);
        sendHealth(mother(g, 1), other.moves());

        UUID id = askCopy(token, null);
        problem(open(token, id), 409, "data-export-not-ready");
        assertThat(app("POST", EXPORTS, token, body(id, null)).statusCode()).isEqualTo(202);
        assertThat(ok(app("GET", EXPORTS, token, null)).path("exports")).hasSize(1);
        assertThat(exports.work()).isEqualTo(1);
        JsonNode listed = ok(app("GET", EXPORTS, token, null)).path("exports").get(0);
        assertThat(listed.path("status").asString()).isEqualTo("ready");
        assertThat(listed.path("size").asLong()).isPositive();

        Map<String, byte[]> files = copy(token, id);
        assertThat(files).containsKeys("tus-datos.pdf", "tus-datos.json");
        assertThat(files.keySet()).anyMatch(n -> n.startsWith("recibos/"));
        JsonNode s = sections(files);
        assertThat(names(s)).contains("people", "memberships", "health", "health-changes", "health-accesses", "signups", "payments", "payment-proofs",
                "signatures", "notification-preferences", "devices", "account", "sessions");
        String text = new String(files.get("tus-datos.json"), StandardCharsets.UTF_8);
        assertThat(text).contains("Alergia-inventada", "Camiseta inventada", "Pañoleta inventada", "Salida a la sierra", f.mother().email())
                .contains("Mayor 0", "Peque 0").doesNotContain("Mayor 1", "Peque 1", "Madre 1", other.mother().email());
        assertThat(output.getAll()).doesNotContain("the copy of the data has no text for").doesNotContain("Alergia-inventada");

        // At rest it is encrypted, and only whoever asked for it can open it: not another family, nor the kraal.
        assertThat(new String(in(g, () -> store.read("data-exports/" + id)), StandardCharsets.ISO_8859_1)).doesNotStartWith("PK");
        problem(open(mother(g, 1), id), 404, "not-found");
        problem(open(secretary(g), id), 404, "not-found");
        assertThat(app("GET", EXPORTS + "/" + id + "/content", null, null).statusCode()).isEqualTo(401);
        assertThat(one("select string_agg(action, ',' order by occurred_at) from platform.audit where tenant_id = '" + g.id() + "' and data = 'data-export'"))
                .isEqualTo("prepare,download");
        // It is told to that account, and only to it.
        events();
        assertThat(all("select account_id::text from activities.notification where kind = 'data-export-ready' and reference_id = '" + id + "'"))
                .containsExactly(f.mother().account().toString());

        later(Duration.ofHours(73));
        problem(open(token, id), 409, "data-export-expired");
        exports.work();
        assertThat(in(g, () -> store.exists("data-exports/" + id))).isFalse();
        assertThat(ok(app("GET", EXPORTS, token, null)).path("exports").get(0).path("status").asString()).isEqualTo("expired");
    }

    @Test
    void the_copy_of_one_person_has_only_that_person() throws Exception {
        Group g = group(2);
        Family f = g.families().get(0);
        String token = mother(g, 0);
        problem(app("POST", EXPORTS, token, body(Ids.newId(), g.families().get(1).moves())), 404, "not-found");
        problem(app("POST", EXPORTS, token, "{}"), 400, "invalid-request");
        UUID id = askCopy(token, f.moves());
        // Asking again while it is being prepared gives the same one.
        assertThat(read(app("POST", EXPORTS, token, body(Ids.newId(), f.moves()))).path("id").asString()).isEqualTo(id.toString());
        exports.work();
        Map<String, byte[]> files = copy(token, id);
        assertThat(names(sections(files))).doesNotContain("account", "sessions", "devices");
        assertThat(new String(files.get("tus-datos.json"), StandardCharsets.UTF_8)).contains("Mayor 0").doesNotContain("Peque 0");
    }

    @Test
    void without_the_right_to_see_the_record_it_is_not_in_the_copy_and_losing_it_closes_an_earlier_one() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String token = mother(g, 0);
        sendHealth(token, f.moves());
        sendHealth(token, f.stays());
        UUID before = askCopy(token, null);
        exports.work();
        assertThat(sections(copy(token, before)).path("health-changes")).hasSize(2);
        // Copying the record is audited, but it does not count as having opened it.
        assertThat(all("select distinct action from platform.audit where subject_id = '" + f.moves() + "' and data = 'health.record' and account_id = '"
                + f.mother().account() + "' order by action")).contains("copied");
        HttpResponse<String> r = submit("PUT", "/v1/kraal/members/" + f.moves() + "/guardians/" + f.mother().person() + "/rights",
                session(g.coordinator(), g.id()), "{\"rights\":[\"notices\"],\"reason\":\"Motivo reservado\"}");
        assertThat(r.statusCode()).as(r.body()).isBetween(200, 204);
        events();
        problem(open(token, before), 409, "data-export-expired");

        UUID after = askCopy(token, null);
        exports.work();
        Map<String, byte[]> files = copy(token, after);
        assertThat(sections(files).path("health-changes")).hasSize(1);
        assertThat(sections(files).path("health-changes").get(0).path("person").asString()).startsWith("Peque 0");
        assertThat(new String(files.get("tus-datos.json"), StandardCharsets.UTF_8)).doesNotContain("Motivo reservado");
    }

    @Test
    void no_more_than_ten_copies_a_day() throws Exception {
        Group g = group(1);
        String token = mother(g, 0);
        for (int i = 0; i < 10; i++) {
            askCopy(token, null);
            sql(g.id(), "update groups.data_export set status = 'failed'");
        }
        problem(app("POST", EXPORTS, token, body(Ids.newId(), null)), 429, "too-many-requests");
    }

    /** The seeded family has documents, files and requests of every kind: every label is there. */
    @Test
    void the_copy_of_the_seeded_family_has_its_documents_and_no_label_is_missing(CapturedOutput output) throws Exception {
        for (String who : List.of("ana", "sofia", "carmen")) {
            String token = seeded(who, "brezo");
            UUID id = askCopy(token, null);
            exports.work();
            Map<String, byte[]> files = copy(token, id);
            String text = new String(files.get("tus-datos.json"), StandardCharsets.UTF_8);
            assertThat(text.contains("Lucía")).as(who).isEqualTo(who.equals("ana"));
            if (who.equals("ana")) {
                assertThat(text).contains("Mario").doesNotContain("Hugo");
                assertThat(names(sections(files))).contains("signatures");
            }
            if (who.equals("sofia")) {
                assertThat(names(sections(files))).contains("documents");
                assertThat(files.keySet()).anyMatch(n -> n.startsWith("documentos/"));
            }
        }
        assertThat(output.getAll()).doesNotContain("the copy of the data has no text for");
    }

    // --- Deleting the account ---

    @Test
    void whoever_deletes_their_account_cannot_sign_in_again_and_the_members_record_stays() throws Exception {
        Group g = paying(2);
        Family f = g.families().get(0);
        String token = mother(g, 0);
        used(g, f, token);
        askCopy(token, null);
        exports.work();
        JsonNode preview = ok(app("GET", DELETION, token, null)).path("groups");
        assertThat(preview).hasSize(1);
        assertThat(preview.get(0).path("onlyCoordinator").asBoolean()).isFalse();
        // The father has no account: nobody would be left.
        preview.get(0).path("people").forEach(p -> assertThat(p.path("onlyGuardian").asBoolean()).isTrue());
        String old = Tokens.with(f.mother().subject(), sid(), Map.of("auth_time", clock.instant().minusSeconds(3600).getEpochSecond()));
        problem(app("POST", DELETION, old, null), 403, "sign-in-again-required");

        String now = justSignedIn(f.mother(), g);
        HttpResponse<String> r = app("POST", DELETION, now, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(204);
        assertThat(provider.deleted).contains(f.mother().subject());
        // Neither with the sessions it had nor by registering again with a token that is still valid.
        for (String t : List.of(now, token, Tokens.of(f.mother().subject(), sid()))) {
            assertThat(app("GET", "/v1/family/home", t, null).statusCode()).isIn(401, 403);
        }
        String again = Tokens.with(f.mother().subject(), sid(), Map.of("email", f.mother().email(), "email_verified", true));
        problem(submit("POST", "/v1/accounts", again, "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}"), 401, "unauthenticated");

        events();
        nothingLeft("account", f.mother().account(), Set.of("account_id"));
        assertThat(permissions.objectsWith(f.mother().account(), Relations.CAN_VIEW, "member")).isEmpty();
        assertThat(all("select type from access.account_outbox where account_id = '" + f.mother().account() + "'")).contains("access.account-deleted.v1");
        // The members, their health and their payments are the group's.
        assertThat(sql(g.id(), "select name from groups.person where id = '" + f.moves() + "'")).isEqualTo("Mayor 0");
        assertThat(sql(g.id(), "select name from groups.person where id = '" + f.mother().person() + "'")).isEqualTo("Madre 0");
        assertThat(sql(g.id(), "select count(*) from groups.health_record_version where member_id = '" + f.moves() + "'")).isEqualTo("1");
        ok(get("/v1/kraal/members/" + f.moves(), secretary(g)));
        // The other family is as it was.
        ok(app("GET", "/v1/family/home", mother(g, 1), null));
    }

    @Test
    void if_it_stops_halfway_it_goes_on_without_repeating_what_was_done(CapturedOutput output) throws Exception {
        Group g = group(1);
        Adult who = g.families().get(0).mother();
        phone(mother(g, 0));
        eraser.fail = true;
        assertThat(app("POST", DELETION, justSignedIn(who, g), null).statusCode()).isEqualTo(204);
        String steps = "select step || ' ' || done_at from access.account_deletion_step where account_id = '" + who.account() + "' order by done_at, step";
        List<String> done = all(steps);
        assertThat(done).hasSize(5);
        assertThat(String.join(" ", done)).contains("provider", "permissions", "groups/" + g.id()).doesNotContain("treasury");
        problem(app("POST", DELETION, justSignedInOnly(who), null), 404, "signup-pending");
        assertThat(all("select finished_at::text from access.account_deletion where account_id = '" + who.account() + "'")).containsExactly((String) null);

        eraser.fail = false;
        assertThat(deletion.resume()).isZero();
        later(Duration.ofMinutes(10));
        assertThat(deletion.resume()).isEqualTo(1);
        assertThat(all(steps)).containsAll(done).hasSizeGreaterThan(done.size());
        nothingLeft("account", who.account(), Set.of("account_id"));
        assertThat(deletion.resume()).isZero();
        assertThat(output.getAll()).contains("stopped halfway").doesNotContain("Lucía Herrero Campos");
    }

    String justSignedInOnly(Adult who) {
        return Tokens.with(who.subject(), sid(), Map.of("auth_time", clock.instant().getEpochSecond()));
    }

    @Test
    void if_the_provider_does_not_answer_the_account_is_closed_anyway() throws Exception {
        Group g = group(1);
        Adult who = g.families().get(0).mother();
        provider.fail = true;
        assertThat(app("POST", DELETION, justSignedIn(who, g), null).statusCode()).isEqualTo(204);
        assertThat(app("GET", "/v1/family/home", Tokens.of(who.subject(), sid()), null).statusCode()).isIn(401, 403);
        provider.fail = false;
        later(Duration.ofMinutes(10));
        assertThat(deletion.resume()).isEqualTo(1);
        assertThat(provider.deleted).contains(who.subject());
    }

    @Test
    void an_account_in_two_groups_is_told_that_it_affects_both() throws Exception {
        JsonNode groups = ok(app("GET", DELETION, seeded("carmen", "brezo"), null)).path("groups");
        assertThat(groups).hasSize(2);
        assertThat(groups.toString()).contains(SeedData.group("brezo").toString(), SeedData.group("drago").toString()).contains("Hugo");
        assertThat(ok(app("GET", DELETION, seeded("marta", "brezo"), null)).path("groups").get(0).path("onlyCoordinator").asBoolean()).isTrue();
    }

    // --- Leaving, and having the data deleted ---

    @Test
    void a_family_asks_to_leave_the_secretary_handles_it_and_it_is_completed_after_the_last_day() throws Exception {
        Group g = paying(1);
        Family f = g.families().get(0);
        String token = mother(g, 0);
        asked(g, f.moves(), "Camiseta inventada", 1500, in(10));
        ok(signUp(token, id(outing(g, "")), f.moves()));
        sendHealth(token, f.moves());
        JsonNode me = person(ok(app("GET", "/v1/family/privacy", token, null)), f.moves());
        assertThat(me.path("canAsk").asBoolean()).isTrue();
        assertThat(me.path("inGroup").asBoolean()).isTrue();

        UUID id = request(token, f.moves(), "withdrawal");
        assertThat(read(app("POST", REQUESTS, token, ask(id, f.moves(), "withdrawal"))).path("id").asString()).isEqualTo(id.toString());
        assertThat(problem(app("POST", REQUESTS, token, ask(Ids.newId(), f.moves(), "erasure")), 409, "rights-request-open")
                .path("rightsRequestId").asString()).isEqualTo(id.toString());
        String secretary = secretary(g);
        JsonNode summary = ok(get("/v1/kraal/members/" + f.moves() + "/withdrawal-summary?lastDay=" + in(1), secretary));
        assertThat(summary.path("closes").path("payments").asInt()).isEqualTo(1);
        assertThat(summary.path("closes").path("signups").asInt()).isEqualTo(1);
        assertThat(summary.path("closes").path("openRequests").asInt()).isEqualTo(1);
        assertThat(summary.path("closes").path("kraalAccess").asInt()).isEqualTo(1);
        assertThat(summary.path("keeps")).hasSize(7);
        assertThat(area(ok(get("/v1/kraal/summary", secretary)))).isEqualTo(1);

        JsonNode detail = ok(get(INBOX + "/" + id, secretary));
        assertThat(detail.path("guardians")).hasSize(2);
        assertThat(detail.path("request").path("answerBy").asString()).isEqualTo(today(MADRID).plusMonths(1).toString());
        problem(accept(secretary, id, null), 400, "invalid-request");
        ok(accept(secretary, id, in(1)));
        ok(accept(secretary, id, in(1)));
        problem(submit("POST", INBOX + "/" + id + "/reject", secretary, "{\"reason\":\"No\"}"), 409, "rights-request-closed");
        problem(app("POST", REQUESTS + "/" + id + "/cancel", token, null), 409, "rights-request-closed");
        assertThat(person(ok(app("GET", "/v1/family/privacy", token, null)), f.moves()).path("lastDay").asString()).isEqualTo(in(1).toString());
        rights.review();
        assertThat(requestStatus(g, id)).isEqualTo("accepted");
        goTo(in(2), MADRID);
        turnover.review();
        events();
        rights.review();
        assertThat(requestStatus(g, id)).isEqualTo("completed");
        // Leaving deletes nothing.
        assertThat(sql(g.id(), "select name from groups.person where id = '" + f.moves() + "'")).isEqualTo("Mayor 0");
        assertThat(sql(g.id(), "select count(*) from groups.health_change_request where member_id = '" + f.moves() + "'")).isEqualTo("1");
    }

    static int area(JsonNode summary) {
        for (JsonNode a : summary.path("areas")) {
            if (a.path("key").asString().equals("rights-requests")) {
                return a.path("count").asInt();
            }
        }
        return -1;
    }

    static JsonNode person(JsonNode privacy, UUID id) {
        for (JsonNode p : privacy.path("people")) {
            if (p.path("id").asString().equals(id.toString())) {
                return p;
            }
        }
        throw new AssertionError(privacy.toString());
    }

    @Test
    void an_accepted_erasure_leaves_nothing_the_retention_does_not_keep() throws Exception {
        Group g = paying(2);
        Family f = g.families().get(0);
        String token = mother(g, 0);
        used(g, f, token);
        UUID copy = askCopy(token, null);
        exports.work();
        UUID receiptPayment = UUID.fromString(one("select id from treasury.payment where member_id = '" + f.moves() + "'"));

        UUID first = request(token, f.moves(), "erasure");
        ok(accept(secretary(g), first, today(MADRID)));
        // Not while they are in the group, nor right after leaving.
        rights.review();
        assertThat(requestStatus(g, first)).isEqualTo("accepted");
        goTo(in(1), MADRID);
        turnover.review();
        events();
        rights.review();
        assertThat(requestStatus(g, first)).isEqualTo("accepted");
        assertThat(sql(g.id(), "select name from groups.person where id = '" + f.moves() + "'")).isEqualTo("Mayor 0");

        goTo(in(2), MADRID);
        eraser.fail = true;
        assertThat(rights.review().failed()).isEqualTo(1);
        // The identity goes last: with something still to do, they can be found.
        assertThat(sql(g.id(), "select name from groups.person where id = '" + f.moves() + "'")).isEqualTo("Mayor 0");
        eraser.fail = false;
        assertThat(rights.review().completed()).isEqualTo(1);
        assertThat(requestStatus(g, first)).isEqualTo("completed");
        events();
        nothingLeft("member", f.moves(), Set.of("member_id", "person_id"));
        assertThat(sql(g.id(), "select name || surnames || coalesce(birth_date::text, '') from groups.person where id = '" + f.moves() + "'")).isEmpty();
        assertThat(in(g, () -> store.exists("data-exports/" + copy))).isFalse();
        // What is kept: the accounting, the signatures and, blocked, who they were.
        assertThat(one("select count(*) from treasury.receipt where payment_id = '" + receiptPayment + "'")).isEqualTo("1");
        assertThat(sql(g.id(), "select count(*) from groups.signature where member_id = '" + f.moves() + "'")).isNotEqualTo("0");
        assertThat(sql(g.id(), "select count(*) from groups.blocked_identity")).isEqualTo("1");
        assertThat(events(g.id(), "groups.member-erased.v1", f.moves())).isEqualTo("1");
        JsonNode detail = ok(get(INBOX + "/" + first, secretary(g)));
        assertThat(detail.path("request").has("member")).isFalse();
        problem(get("/v1/kraal/members/" + f.moves(), secretary(g)), 404, "not-found");

        // The sibling and the parents are as they were, until the sibling is deleted too.
        ok(app("GET", "/v1/family/children/" + f.stays(), token, null));
        assertThat(sql(g.id(), "select count(*) from groups.health_change_request where member_id = '" + f.stays() + "'")).isEqualTo("1");
        assertThat(sql(g.id(), "select name from groups.person where id = '" + f.father() + "'")).isEqualTo("Padre 0");
        UUID second = request(token, f.stays(), "erasure");
        ok(accept(secretary(g), second, today(MADRID)));
        goTo(in(1), MADRID);
        turnover.review();
        events();
        rights.review();
        goTo(in(2), MADRID);
        rights.review();
        assertThat(requestStatus(g, second)).isEqualTo("completed");
        assertThat(sql(g.id(), "select string_agg(name, '') from groups.person where id in ('" + f.father() + "', '" + f.mother().person() + "')")).isEmpty();
        assertThat(all("select id::text from access.account_person where account_id = '" + f.mother().account() + "'")).isEmpty();
        // The other family is as it was.
        assertThat(sql(g.id(), "select name from groups.person where id = '" + g.families().get(1).moves() + "'")).isEqualTo("Mayor 1");
        // And when the longest term ends, nobody knows who they were.
        goTo(today(MADRID).plusYears(8), MADRID);
        rights.review();
        assertThat(sql(g.id(), "select count(*) from groups.blocked_identity")).isEqualTo("0");
    }

    /** Every table the inventory says is deleted: not a row with that id in any of those columns, whatever the module. */
    static void nothingLeft(String of, UUID id, Set<String> columns) throws Exception {
        int looked = 0;
        for (PersonalDataInventory.Table t : PersonalDataInventory.read()) {
            if (!(of.equals("member") ? t.member() : t.account()).equals(PersonalDataInventory.ERASED)) {
                continue;
            }
            String[] name = t.table().split("\\.");
            for (String column : all("select column_name from information_schema.columns where table_schema = '" + name[0] + "' and table_name = '" + name[1] + "'")) {
                if (columns.contains(column)) {
                    looked++;
                    assertThat(all("select 1 from " + t.table() + " where " + column + " = '" + id + "'")).as(t.table() + "." + column).isEmpty();
                } else if (of.equals("member") && column.equals("member_ids")) {
                    assertThat(all("select 1 from " + t.table() + " where '" + id + "' = any(member_ids)")).as(t.table()).isEmpty();
                }
            }
        }
        assertThat(looked).isGreaterThan(8);
    }

    @Test
    void the_group_can_say_no_with_a_reason_and_the_family_can_change_its_mind() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String token = mother(g, 0);
        UUID rejected = request(token, f.moves(), "erasure");
        problem(submit("POST", INBOX + "/" + rejected + "/reject", secretary(g), "{\"reason\":\" \"}"), 400, "invalid-request");
        ok(submit("POST", INBOX + "/" + rejected + "/reject", secretary(g), "{\"reason\":\"Falta la otra firma\"}"));
        JsonNode mine = ok(app("GET", REQUESTS, token, null)).path("requests").get(0);
        assertThat(mine.path("status").asString()).isEqualTo("rejected");
        assertThat(mine.path("reason").asString()).isEqualTo("Falta la otra firma");
        flow();
        assertThat(kinds(f.mother())).contains("rights-request-resolved");
        emails.sent.forEach(e -> assertThat(e.toString()).doesNotContain("Falta la otra firma"));

        UUID cancelled = request(token, f.moves(), "withdrawal");
        ok(app("POST", REQUESTS + "/" + cancelled + "/cancel", token, null));
        assertThat(ok(app("GET", REQUESTS, token, null)).path("requests").get(0).path("status").asString()).isEqualTo("cancelled");
        problem(accept(secretary(g), cancelled, today(MADRID)), 409, "rights-request-closed");
        assertThat(ok(get(INBOX + "?status=open", secretary(g))).path("requests")).isEmpty();
        assertThat(ok(get(INBOX + "?status=closed", secretary(g))).path("requests")).hasSize(2);
    }

    @Test
    void the_group_is_told_once_before_the_term_ends() throws Exception {
        Group g = group(1);
        UUID id = request(mother(g, 0), g.families().get(0).moves(), "withdrawal");
        flow();
        assertThat(kinds(g.secretary())).contains("rights-request-submitted");
        rights.review();
        assertThat(sql(g.id(), "select due_told_at from groups.rights_request where id = '" + id + "'")).isNull();
        goTo(today(MADRID).plusMonths(1).minusDays(3), MADRID);
        rights.review();
        rights.review();
        flow();
        assertThat(all("select count(*)::text from activities.notification where kind = 'rights-request-due' and account_id = '" + g.secretary().account() + "'"))
                .containsExactly("1");
        goTo(in(10), MADRID);
        assertThat(ok(get(INBOX, secretary(g))).path("requests").get(0).path("overdue").asBoolean()).isTrue();
    }

    @Test
    void who_can_ask_and_who_can_answer() throws Exception {
        Group g = group(2);
        Group elsewhere = group(1);
        Family f = g.families().get(0);
        UUID id = request(mother(g, 0), f.moves(), "withdrawal");
        // Another family, another group and whoever cannot sign.
        problem(app("POST", REQUESTS, mother(g, 1), ask(Ids.newId(), f.moves(), "withdrawal")), 404, "not-found");
        problem(app("POST", REQUESTS + "/" + id + "/cancel", mother(g, 1), null), 404, "not-found");
        assertThat(ok(app("GET", REQUESTS, mother(g, 1), null)).path("requests")).isEmpty();
        submit("PUT", "/v1/kraal/members/" + f.stays() + "/guardians/" + f.mother().person() + "/rights", session(g.coordinator(), g.id()),
                "{\"rights\":[\"view\"],\"reason\":\"Prueba\"}");
        events();
        permissions.withdraw(List.of(Tuple.of(FgaObject.account(f.mother().account()), Relations.CAN_SIGN, FgaObject.member(f.stays()))));
        problem(app("POST", REQUESTS, mother(g, 0), ask(Ids.newId(), f.stays(), "withdrawal")), 403, "missing-right");
        assertThat(person(ok(app("GET", "/v1/family/privacy", mother(g, 0), null)), f.stays()).path("canAsk").asBoolean()).isFalse();
        // In the kraal: the secretary and the group coordination; nobody else, and nobody from another group.
        for (Adult a : List.of(g.treasurer(), g.cubsCoordinator(), f.mother())) {
            String t = session(a, g.id());
            problem(get(INBOX, t), 403, "forbidden");
            problem(get(INBOX + "/" + id, t), 403, "forbidden");
            problem(accept(t, id, today(MADRID)), 403, "forbidden");
            problem(submit("POST", INBOX + "/" + id + "/reject", t, "{\"reason\":\"No\"}"), 403, "forbidden");
            problem(get("/v1/kraal/members/" + f.moves() + "/withdrawal-summary", t), 403, "forbidden");
        }
        String outsider = secretary(elsewhere);
        problem(get(INBOX + "/" + id, outsider), 404, "not-found");
        problem(accept(outsider, id, today(MADRID)), 404, "not-found");
        problem(submit("POST", INBOX + "/" + id + "/reject", outsider, "{\"reason\":\"No\"}"), 404, "not-found");
        problem(get("/v1/kraal/members/" + f.moves() + "/withdrawal-summary", outsider), 404, "not-found");
        assertThat(ok(get(INBOX, outsider)).path("requests")).isEmpty();
        for (String path : List.of("/v1/family/privacy", EXPORTS, REQUESTS, INBOX, DELETION)) {
            assertThat(app("GET", path, null, null).statusCode()).as(path).isEqualTo(401);
        }
        ok(get(INBOX + "/" + id, session(g.coordinator(), g.id())));
    }

    @Test
    void anybody_can_read_the_legal_texts_and_the_samples_say_so() throws Exception {
        for (String document : List.of("notice", "privacy", "cookies")) {
            JsonNode t = ok(get("/v1/legal-texts/" + document, null, "Accept-Language", "ca-ES"));
            assertThat(t.path("draft").asBoolean()).isTrue();
            assertThat(t.path("language").asString()).isEqualTo("es-ES");
            assertThat(t.path("paragraphs").get(0).asString()).contains("BORRADOR");
        }
        problem(get("/v1/legal-texts/other", null), 404, "not-found");
    }

    /** Even a bug cannot delete them: only the deletion of a person says it is one. */
    @Test
    void outside_an_erasure_the_database_refuses_to_delete() throws Exception {
        Group g = group(1);
        sendHealth(mother(g, 0), g.families().get(0).moves());
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> sql(g.id(), "delete from groups.health_change_request where member_id = '" + g.families().get(0).moves() + "'"))
                .hasMessageContaining("only deleted when erasing");
    }
}
