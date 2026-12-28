package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Tuple;
import app.mikraal.activities.api.NotificationQueue;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.TestSetup;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.clock.AdjustableClock;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.Dispatcher;
import app.mikraal.platform.push.PushChannel.Push;
import app.mikraal.platform.testing.FakeBrowser;
import app.mikraal.platform.testing.TestDatabase;
import java.net.URI;
import java.net.http.HttpRequest;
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
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 11, first part: a scouter's notice to their section, the queue that takes it out by push and email, and the
 * phones. New families in Brezo's troop where a right or a phone changes; the seed where that is the point. Made-up
 * data only.
 */
class NoticesTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final UUID BREZO = SeedData.group("brezo");
    static final UUID DRAGO = SeedData.group("drago");
    static final UUID TROOP = SeedData.section("brezo", "troop");
    static final UUID CUBS = SeedData.section("brezo", "cubs");
    static final UUID DRAGO_CUBS = SeedData.section("drago", "cubs");
    static final UUID LUCIA = SeedData.person("brezo", "lucia");
    static final UUID MARIO = SeedData.person("brezo", "mario");
    static final UUID NOA = SeedData.person("drago", "noa");
    static final UUID SEEDED_BREZO = UUID.fromString("019af232-b2e1-7a91-8d81-1a2b3c4d5ef1");
    static final UUID SEEDED_DRAGO = UUID.fromString("019af232-b2e4-7d94-8a84-4d5e6f7a8b24");
    static final String ALL_RIGHTS = "[\"view\",\"documents\",\"sign\",\"pay\",\"notices\",\"pickup\"]";
    static final String WITHOUT_NOTICES = "[\"view\",\"documents\",\"sign\",\"pay\",\"pickup\"]";
    static final String TEXT = "Traed el inhalador y 12,50 euros (texto inventado)";

    @Autowired
    Clock clock;
    @Autowired
    Permissions permissions;
    @Autowired
    NotificationQueue queue;
    @Autowired
    Dispatcher dispatcher;
    @Autowired
    TestSetup.RecordingEmail emails;
    @Autowired
    TestSetup.RecordingPush pushes;

    /** What other tests left waiting does not count here. */
    @BeforeEach
    void emptyQueue() {
        while (queue.deliver() > 0) {
            // Until nothing is due.
        }
    }

    @AfterEach
    void reset() {
        ((AdjustableClock) clock).reset();
        pushes.failing.clear();
        pushes.gone.clear();
        emails.failing.clear();
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    record Family(String token, UUID account, UUID member, UUID guardian, String surnames, String email) {
    }

    static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    static JsonNode ok(HttpResponse<String> r) {
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    HttpResponse<String> app(String method, String path, String token, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .method(method, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json))
                .header("Content-Type", "application/json").header("Mikraal-App", "1.0.0");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    String kraalSession(String key, UUID group) throws Exception {
        String token = Tokens.withSecondFactor(SeedData.subject(key), sid());
        set(token, group);
        return token;
    }

    String familySession(String key, UUID group) throws Exception {
        String token = Tokens.of(SeedData.subject(key), sid());
        set(token, group);
        return token;
    }

    void set(String token, UUID group) throws Exception {
        ok(submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + group + "\"}"));
    }

    HttpResponse<String> send(String token, UUID id, UUID section, String text) throws Exception {
        return submit("POST", "/v1/kraal/notices", token, "{\"id\":\"" + id + "\",\"sectionId\":\"" + section + "\",\"text\":\""
                + text + "\"}");
    }

    /** Raúl, scouter of the troop, sends one. */
    UUID sent() throws Exception {
        UUID id = Ids.newId();
        ok(send(kraalSession("raul", BREZO), id, TROOP, TEXT));
        return id;
    }

    JsonNode totals(UUID id) throws Exception {
        return ok(get("/v1/kraal/notices/" + id, kraalSession("raul", BREZO)));
    }

    Family family(String rights) throws Exception {
        String subject = UUID.randomUUID().toString();
        String email = "notices-" + subject.substring(0, 8) + "@example.com";
        String token = Tokens.with(subject, sid(), Map.of("email", email, "email_verified", true));
        UUID account = Ids.newId();
        assertThat(submit("POST", "/v1/accounts", token, "{\"id\":\"" + account + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}")
                .statusCode()).isEqualTo(201);
        String surnames = "Avisos " + subject.substring(0, 6);
        UUID member = enroll(token, surnames, rights);
        set(token, BREZO);
        UUID guardian = UUID.fromString(sql("select guardian_id from groups.guardianship where member_id = '" + member + "'").get(0));
        return new Family(token, account, member, guardian, surnames, email);
    }

    UUID enroll(String token, String surnames, String rights) throws Exception {
        UUID id = Ids.newId();
        String draft = "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO + "\",\"forWhom\":\"child\",\"member\":{\"name\":\"Nora\","
                + "\"surnames\":\"" + surnames + "\",\"birthDate\":\"2013-04-04\"},\"guardians\":[{\"name\":\"Padre\",\"surnames\":\""
                + surnames + "\",\"relationship\":\"father\",\"isMe\":true}],\"emergencyContact\":{\"name\":\"Tía\","
                + "\"phone\":\"+34 600 000 000\"}}";
        ok(app("POST", "/v1/family/enrollments", token, draft));
        ok(app("POST", "/v1/family/enrollments/" + id + "/submit", token, null));
        return UUID.fromString(ok(submit("POST", "/v1/kraal/enrollments/" + id + "/admit", kraalSession("irene", BREZO),
                "{\"rights\":[{\"index\":0,\"rights\":" + rights + "}]}")).path("memberId").asString());
    }

    void setRights(Family f, String rights) throws Exception {
        ok(submit("PUT", "/v1/kraal/members/" + f.member() + "/guardians/" + f.guardian() + "/rights", kraalSession("marta", BREZO),
                "{\"rights\":" + rights + ",\"reason\":\"Prueba inventada\"}"));
    }

    record Phone(UUID id, String endpoint) {
    }

    Phone phone(String session) throws Exception {
        Phone p = new Phone(Ids.newId(), FakeBrowser.SERVICE + UUID.randomUUID());
        register(session, p.id(), p.endpoint());
        return p;
    }

    void register(String session, UUID id, String endpoint) throws Exception {
        assertThat(app("PUT", "/v1/family/devices/" + id, session, FakeBrowser.registration(endpoint)).statusCode())
                .isEqualTo(204);
    }

    int devices(UUID account) throws Exception {
        return Integer.parseInt(sql("select count(*) from activities.device where account_id = '" + account + "'").get(0));
    }

    int emailsTo(String address) {
        return (int) emails.to(address).stream().filter(e -> e.subject().startsWith("Nuevo aviso de")).count();
    }

    /** Only the notices': the admission of the family is told too (package 11, second part). */
    List<app.mikraal.platform.push.PushChannel.Push> noticePushes(String endpoint) {
        return pushes.to(endpoint).stream().filter(p -> "notice".equals(p.data().get("kind"))).toList();
    }

    void later(Duration d) {
        AdjustableClock c = (AdjustableClock) clock;
        c.set(c.instant().plus(d));
    }

    /** First column, as the superuser: it sees every group. */
    static List<String> sql(String sql) throws Exception {
        try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement s = c.createStatement(); ResultSet rs = s.executeQuery(sql)) {
            List<String> r = new ArrayList<>();
            while (rs.next()) {
                r.add(rs.getString(1));
            }
            return r;
        }
    }

    static List<String> ids(JsonNode list) {
        List<String> r = new ArrayList<>();
        list.forEach(n -> r.add(n.path("id").asString()));
        return r;
    }

    // --- «Un aviso llega solo a familias con derecho a recibir comunicaciones» ------------------------------------

    @Test
    void a_notice_reaches_exactly_the_accounts_with_the_right_in_that_section() throws Exception {
        Family with = family(ALL_RIGHTS);
        Family without = family(WITHOUT_NOTICES);
        UUID id = sent();
        Set<String> expected = new TreeSet<>(sql("""
                select distinct ap.account_id::text from groups.membership m
                join groups.guardianship g on g.member_id = m.person_id and g.valid_to is null
                join groups.guardian_rights r on r.guardianship_id = g.id and r.valid_to is null and 'notices' = any(r.rights)
                join access.account_person ap on ap.person_id = g.guardian_id and ap.valid_to is null
                where m.role = 'member' and m.valid_to is null and m.section_id = '%s'""".formatted(TROOP)));
        Set<String> actual = new TreeSet<>(sql("select account_id::text from activities.notice_recipient where notice_id = '" + id + "'"));
        assertThat(actual).isEqualTo(expected).contains(with.account().toString(), SeedData.accountId("ana").toString(),
                SeedData.accountId("javier").toString()).doesNotContain(without.account().toString(),
                SeedData.accountId("carmen").toString(), SeedData.accountId("sofia").toString());
        assertThat(totals(id).path("recipients").asInt()).isEqualTo(expected.size());
        queue.deliver();
        assertThat(emailsTo(with.email())).isEqualTo(1);
        assertThat(emailsTo(without.email())).isZero();
        problem(app("GET", "/v1/family/notices/" + id, without.token(), null), 404, "not-found");
        assertThat(ids(ok(app("GET", "/v1/family/notices", without.token(), null)).path("notices"))).doesNotContain(id.toString());
    }

    @Test
    void with_two_children_in_the_section_it_arrives_once_and_says_whom_it_is_about() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID second = enroll(f.token(), f.surnames(), ALL_RIGHTS);
        Phone p = phone(f.token());
        UUID id = sent();
        queue.deliver();
        queue.deliver();
        assertThat(noticePushes(p.endpoint())).hasSize(1);
        assertThat(emailsTo(f.email())).isEqualTo(1);
        JsonNode n = ok(app("GET", "/v1/family/notices/" + id, f.token(), null));
        assertThat(ids(n.path("members"))).containsExactlyInAnyOrder(f.member().toString(), second.toString());
    }

    @Test
    void it_is_read_with_who_wrote_it_and_the_section_and_filtered_by_child() throws Exception {
        UUID id = sent();
        String ana = familySession("ana", BREZO);
        JsonNode n = ok(app("GET", "/v1/family/notices/" + id, ana, null));
        assertThat(n.path("text").asString()).isEqualTo(TEXT);
        assertThat(n.path("sender").path("name").asString()).isEqualTo("Raúl");
        assertThat(n.path("section").path("id").asString()).isEqualTo(TROOP.toString());
        assertThat(n.path("members").get(0).path("isMe").asBoolean()).isFalse();
        // Nothing of the kraal's: how many received or read it.
        for (String field : List.of("recipients", "families", "delivered", "undelivered", "membersNotReached", "senderAccountId")) {
            assertThat(n.has(field)).as(field).isFalse();
        }
        assertThat(ids(ok(app("GET", "/v1/family/notices?memberId=" + LUCIA, ana, null)).path("notices"))).contains(id.toString());
        assertThat(ids(ok(app("GET", "/v1/family/notices?memberId=" + MARIO, ana, null)).path("notices"))).doesNotContain(id.toString());
        problem(app("GET", "/v1/family/notices?memberId=" + SeedData.person("brezo", "hugo"), ana, null), 404, "not-found");
        problem(app("GET", "/v1/family/notices?before=" + Ids.newId(), ana, null), 404, "not-found");
    }

    @Test
    void reading_it_lowers_the_unread_count_and_the_kraal_sees_totals_without_names() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID id = sent();
        assertThat(ok(app("GET", "/v1/family/notices", f.token(), null)).path("unread").asInt()).isEqualTo(1);
        // Opening the detail is not reading it on purpose: only marking it.
        assertThat(ok(app("GET", "/v1/family/notices/" + id, f.token(), null)).path("read").asBoolean()).isFalse();
        assertThat(ok(app("POST", "/v1/family/notices/" + id + "/read", f.token(), null)).path("read").asBoolean()).isTrue();
        String first = sql("select read_at from activities.notice_recipient where read_at is not null and notice_id = '" + id + "'").get(0);
        later(Duration.ofHours(1));
        ok(app("POST", "/v1/family/notices/" + id + "/read", f.token(), null));
        assertThat(sql("select read_at from activities.notice_recipient where read_at is not null and notice_id = '" + id + "'"))
                .containsExactly(first);
        assertThat(ok(app("GET", "/v1/family/notices", f.token(), null)).path("unread").asInt()).isZero();
        JsonNode t = totals(id);
        assertThat(t.path("read").asInt()).isEqualTo(1);
        assertThat(t.toString()).doesNotContain(f.surnames()).doesNotContain(f.email()).doesNotContain(f.account().toString());
    }

    @Test
    void the_list_goes_in_pages_from_newest_to_oldest_with_nothing_repeated() throws Exception {
        Family f = family(ALL_RIGHTS);
        String raul = kraalSession("raul", BREZO);
        List<String> all = new ArrayList<>();
        for (int i = 0; i < 53; i++) {
            UUID id = Ids.newId();
            ok(send(raul, id, TROOP, "Aviso " + i));
            all.add(0, id.toString());
        }
        JsonNode one = ok(app("GET", "/v1/family/notices", f.token(), null));
        JsonNode two = ok(app("GET", "/v1/family/notices?before=" + ids(one.path("notices")).get(49), f.token(), null));
        assertThat(one.path("hasMore").asBoolean()).isTrue();
        assertThat(two.path("hasMore").asBoolean()).isFalse();
        List<String> seen = new ArrayList<>(ids(one.path("notices")));
        seen.addAll(ids(two.path("notices")));
        assertThat(seen).containsExactlyInAnyOrderElementsOf(all);
        assertThat(one.path("unread").asInt()).isEqualTo(53);
        JsonNode kraal = ok(get("/v1/kraal/notices", raul));
        assertThat(kraal.path("notices")).hasSize(50);
        assertThat(ids(ok(get("/v1/kraal/notices?before=" + ids(kraal.path("notices")).get(49), raul)).path("notices")))
                .doesNotContainAnyElementsOf(ids(kraal.path("notices"))).contains(all.get(52));
    }

    // --- Right withdrawn (custody) --------------------------------------------------------------------------------

    @Test
    void without_the_right_nothing_waiting_is_delivered_and_what_was_received_is_no_longer_shown() throws Exception {
        Family f = family(ALL_RIGHTS);
        Phone p = phone(f.token());
        UUID id = sent();
        setRights(f, WITHOUT_NOTICES);
        queue.deliver();
        assertThat(noticePushes(p.endpoint())).isEmpty();
        assertThat(emailsTo(f.email())).isZero();
        problem(app("GET", "/v1/family/notices/" + id, f.token(), null), 404, "not-found");
        problem(app("POST", "/v1/family/notices/" + id + "/read", f.token(), null), 404, "not-found");
        assertThat(ok(app("GET", "/v1/family/notices", f.token(), null)).path("unread").asInt()).isZero();
        assertThat(totals(id).path("undelivered").asInt()).isPositive();
        setRights(f, ALL_RIGHTS);
        ok(app("GET", "/v1/family/notices/" + id, f.token(), null));
    }

    // --- «Un aviso no se envía dos veces aunque se reintente» -----------------------------------------------------

    @Test
    void sending_again_with_the_same_id_changes_nothing_and_with_another_text_is_a_conflict() throws Exception {
        Family f = family(ALL_RIGHTS);
        Phone p = phone(f.token());
        String raul = kraalSession("raul", BREZO);
        UUID id = Ids.newId();
        List<CompletableFuture<Integer>> same = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            same.add(CompletableFuture.supplyAsync(() -> {
                try {
                    return send(raul, id, TROOP, TEXT).statusCode();
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }));
        }
        assertThat(same.stream().map(CompletableFuture::join).toList()).containsOnly(200);
        queue.deliver();
        ok(send(raul, id, TROOP, TEXT));
        queue.deliver();
        assertThat(noticePushes(p.endpoint())).hasSize(1);
        assertThat(emailsTo(f.email())).isEqualTo(1);
        assertThat(sql("select envelope from activities.outbox where envelope::text like '%" + id + "%'")).hasSize(1);
        problem(send(raul, id, TROOP, "Otro texto"), 409, "conflict");
        // Another scouter with the same id, and the same id in another group.
        problem(send(kraalSession("irene", BREZO), id, TROOP, TEXT), 409, "conflict");
        problem(send(kraalSession("carmen", DRAGO), id, DRAGO_CUBS, TEXT), 409, "conflict");
    }

    @Test
    void two_instances_sending_at_once_do_not_repeat_it() throws Exception {
        Family f = family(ALL_RIGHTS);
        Phone p = phone(f.token());
        sent();
        List<CompletableFuture<Integer>> at = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            at.add(CompletableFuture.supplyAsync(queue::deliver));
        }
        at.forEach(CompletableFuture::join);
        queue.deliver();
        assertThat(noticePushes(p.endpoint())).hasSize(1);
        assertThat(emailsTo(f.email())).isEqualTo(1);
    }

    @Test
    void a_phone_that_fails_is_retried_without_repeating_the_one_that_worked_nor_stopping_the_email() throws Exception {
        Family f = family(ALL_RIGHTS);
        Phone works = phone(f.token());
        Phone fails = phone(f.token());
        pushes.failing.add(fails.endpoint());
        sent();
        queue.deliver();
        assertThat(emailsTo(f.email())).isEqualTo(1);
        assertThat(noticePushes(works.endpoint())).hasSizeLessThanOrEqualTo(1);
        // Not before its time.
        pushes.failing.clear();
        for (int i = 0; i < 3; i++) {
            later(Duration.ofMinutes(5));
            queue.deliver();
        }
        assertThat(noticePushes(works.endpoint())).hasSize(1);
        assertThat(noticePushes(fails.endpoint())).hasSize(1);
        assertThat(noticePushes(works.endpoint()).get(0).id()).isEqualTo(noticePushes(fails.endpoint()).get(0).id());
        assertThat(emailsTo(f.email())).isEqualTo(1);
    }

    @Test
    void when_every_retry_fails_it_is_given_up_and_counted_as_not_delivered() throws Exception {
        Family f = family(ALL_RIGHTS);
        emails.failing.add(f.email());
        UUID id = sent();
        String status = "select d.status from activities.notification_delivery d join activities.notification n on n.id = d.notification_id"
                + " where d.channel = 'email' and n.reference_id = '" + id + "' and n.account_id = '" + f.account() + "'";
        // Twice what one needs: by day this family also has an automatic email failing, and only one of a channel is tried
        // in each pass once it fails.
        for (int i = 0; i < 24; i++) {
            queue.deliver();
            later(Duration.ofMinutes(61));
        }
        assertThat(sql(status)).containsExactly("failed");
        JsonNode t = totals(id);
        assertThat(t.path("inProgress").asInt()).isZero();
        assertThat(t.path("undelivered").asInt()).isPositive();
        assertThat(t.path("delivered").asInt() + t.path("undelivered").asInt()).isEqualTo(t.path("recipients").asInt());
        // The other families did get it.
        assertThat(t.path("delivered").asInt()).isPositive();
        // And it is still there to read.
        ok(app("GET", "/v1/family/notices/" + id, f.token(), null));
    }

    // --- «Ninguna notificación push contiene datos de salud, importes ni motivos de rechazo» --------------------------

    @Test
    void neither_push_nor_email_nor_the_event_carry_the_text_the_sender_or_the_child() throws Exception {
        Family f = family(ALL_RIGHTS);
        Phone p = phone(f.token());
        UUID id = sent();
        queue.deliver();
        Push push = noticePushes(p.endpoint()).get(0);
        String all = push.title() + push.body() + push.data()
                + emails.to(f.email()).stream().filter(e -> e.subject().startsWith("Nuevo aviso de")).toList();
        assertThat(all).doesNotContain("inhalador").doesNotContain("12,50").doesNotContain("Raúl").doesNotContain("Nora")
                .doesNotContain(f.surnames());
        assertThat(push.title() + push.body()).doesNotContain("{");
        assertThat(push.title()).contains(SeedData.groupNode("brezo").list("sections").stream()
                .filter(s -> s.text("key").equals("troop")).findFirst().orElseThrow().text("name"));
        assertThat(push.data()).containsOnly(Map.entry("kind", "notice"), Map.entry("screen", "notice"),
                Map.entry("referenceId", id.toString()), Map.entry("groupId", BREZO.toString()));
        JsonNode event = JSON.readTree(sql("select envelope from activities.outbox where envelope::text like '%" + id + "%'").get(0));
        assertThat(event.path("type").asString()).isEqualTo("activities.notice-sent.v1");
        assertThat(event.path("data").propertyNames()).containsExactlyInAnyOrder("noticeId", "sectionId");
        assertThat(event.toString()).doesNotContain("inhalador");
    }

    // --- «Con el permiso denegado, los avisos se leen dentro de la app» -------------------------------------------

    @Test
    void without_any_phone_it_goes_by_email_and_is_read_in_the_app() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID id = sent();
        queue.deliver();
        assertThat(emailsTo(f.email())).isEqualTo(1);
        assertThat(sql("select d.status || ' ' || d.outcome from activities.notification_delivery d join activities.notification n"
                + " on n.id = d.notification_id where d.channel = 'push' and n.reference_id = '" + id + "' and n.account_id = '"
                + f.account() + "'")).containsExactly("skipped no-device");
        assertThat(ids(ok(app("GET", "/v1/family/notices", f.token(), null)).path("notices"))).containsExactly(id.toString());
    }

    // --- «Un dispositivo dado de baja deja de recibir push y su registro se borra» ---------------------------------

    @Test
    void a_phone_the_push_service_no_longer_knows_is_deleted_and_not_tried_again() throws Exception {
        Family f = family(ALL_RIGHTS);
        Phone p = phone(f.token());
        pushes.gone.add(p.endpoint());
        sent();
        queue.deliver();
        assertThat(devices(f.account())).isZero();
        assertThat(sql("select account_id from activities.device_endpoint_owner where account_id = '" + f.account() + "'")).isEmpty();
        pushes.gone.clear();
        sent();
        queue.deliver();
        assertThat(noticePushes(p.endpoint())).isEmpty();
        assertThat(emailsTo(f.email())).isEqualTo(2);
    }

    @Test
    void removing_the_phone_when_signing_out_stops_its_push_and_is_repeatable() throws Exception {
        Family f = family(ALL_RIGHTS);
        Phone p = phone(f.token());
        for (int i = 0; i < 2; i++) {
            assertThat(app("DELETE", "/v1/family/devices/" + p.id(), f.token(), null).statusCode()).isEqualTo(204);
        }
        sent();
        queue.deliver();
        assertThat(noticePushes(p.endpoint())).isEmpty();
        assertThat(devices(f.account())).isZero();
    }

    @Test
    void a_phone_that_changes_hands_only_gets_the_last_persons() throws Exception {
        Family before = family(ALL_RIGHTS);
        Family now = family(ALL_RIGHTS);
        Phone p = phone(before.token());
        register(now.token(), p.id(), p.endpoint());
        sent();
        queue.deliver();
        assertThat(noticePushes(p.endpoint())).hasSize(1);
        assertThat(sql("select account_id from activities.device_endpoint_owner where device_id = '" + p.id() + "'"))
                .containsExactly(now.account().toString());
        // The previous person removing it does not take it away from the current one.
        assertThat(app("DELETE", "/v1/family/devices/" + p.id(), before.token(), null).statusCode()).isEqualTo(204);
        sent();
        queue.deliver();
        assertThat(noticePushes(p.endpoint())).hasSize(2);
    }

    @Test
    void a_renewed_subscription_replaces_the_old_one_and_the_oldest_phones_give_way() throws Exception {
        Family f = family(ALL_RIGHTS);
        Phone p = phone(f.token());
        register(f.token(), p.id(), p.endpoint() + "-renewed");
        sent();
        queue.deliver();
        assertThat(noticePushes(p.endpoint())).isEmpty();
        assertThat(noticePushes(p.endpoint() + "-renewed")).hasSize(1);
        for (int i = 0; i < 10; i++) {
            later(Duration.ofSeconds(1));
            phone(f.token());
        }
        assertThat(devices(f.account())).isEqualTo(10);
        assertThat(sql("select id from activities.device where id = '" + p.id() + "'")).isEmpty();
        assertThat(sql("select device_id from activities.device_endpoint_owner where account_id = '" + f.account() + "'")).hasSize(10);
    }

    @Test
    void closing_every_session_removes_that_accounts_phones_and_nobody_elses() throws Exception {
        Family closes = family(ALL_RIGHTS);
        Family other = family(ALL_RIGHTS);
        Phone lost = phone(closes.token());
        Phone kept = phone(other.token());
        String envelopes = "select envelope from access.account_outbox where envelope::text like '%access.sessions-closed.v1%' and envelope::text"
                + " like '%" + closes.account() + "%'";
        assertThat(submit("DELETE", "/v1/accounts/me/sessions", closes.token(), null).statusCode()).isBetween(200, 204);
        assertThat(JSON.readTree(sql(envelopes).get(0)).path("data").propertyNames()).containsExactly("accountId");
        // They sign in again on another phone before the event arrives: that one stays.
        later(Duration.ofSeconds(5));
        String again = Tokens.of(sql("select idp_subject from access.account where id = '" + closes.account() + "'").get(0), sid());
        set(again, BREZO);
        Phone fresh = phone(again);
        dispatcher.dispatch();
        dispatcher.dispatch();
        assertThat(sql("select id from activities.device where account_id = '" + closes.account() + "'"))
                .containsExactly(fresh.id().toString());
        assertThat(devices(other.account())).isEqualTo(1);
        sent();
        queue.deliver();
        assertThat(noticePushes(lost.endpoint())).isEmpty();
        assertThat(noticePushes(fresh.endpoint())).hasSize(1);
        assertThat(noticePushes(kept.endpoint())).hasSize(1);
    }

    @Test
    void a_phone_with_wrong_data_is_refused_field_by_field() throws Exception {
        String ana = familySession("ana", BREZO);
        String path = "/v1/family/devices/" + Ids.newId();
        FakeBrowser b = new FakeBrowser();
        String good = FakeBrowser.SERVICE + UUID.randomUUID();
        for (String body : List.of("{}", FakeBrowser.registration("", " ", "x"), "{\"platform\":\"ios\",\"token\":\"x\"}")) {
            assertThat(problem(app("PUT", path, ana, body), 400, "invalid-request").path("fields").toString())
                    .isEqualTo("[\"endpoint\",\"keys.p256dh\",\"keys.auth\"]");
        }
        assertThat(problem(app("PUT", path, ana, FakeBrowser.registration(good, b.p256dh(), b.p256dh())), 400, "invalid-request")
                .path("fields").toString()).isEqualTo("[\"keys.auth\"]");
        problem(app("PUT", "/v1/family/devices/not-an-id", ana, FakeBrowser.registration(good)), 400, "invalid-request");
    }

    /** The server makes requests to the endpoint, so nobody can aim it at an internal address (PushEndpointsTest has them all). */
    @Test
    void an_endpoint_that_is_not_of_a_push_service_is_refused_and_not_stored() throws Exception {
        String ana = familySession("ana", BREZO);
        for (String bad : List.of("https://169.254.169.254/latest/meta-data/", "https://localhost/x", "https://openfga:8080/x",
                "http://fcm.googleapis.com/fcm/send/x", "https://fcm.googleapis.com:8443/x", "https://fcm.googleapis.com@10.0.0.5/x",
                "https://fcm.googleapis.com.example.com/x", FakeBrowser.SERVICE + "x".repeat(2048))) {
            UUID id = Ids.newId();
            JsonNode p = problem(app("PUT", "/v1/family/devices/" + id, ana, FakeBrowser.registration(bad)), 400, "invalid-request");
            assertThat(p.path("fields").toString()).as(bad).isEqualTo("[\"endpoint\"]");
            assertThat(sql("select id from activities.device where id = '" + id + "'")).isEmpty();
        }
    }

    /** Email is the channel that guarantees the delivery, also for whoever only asked for push. */
    @Test
    void a_push_given_up_goes_by_email_even_if_only_push_was_chosen() throws Exception {
        Family f = family(ALL_RIGHTS);
        Phone p = phone(f.token());
        Phone works = phone(f.token());
        assertThat(app("PUT", "/v1/family/notification-preferences", f.token(),
                "{\"preferences\":[{\"type\":\"notices\",\"push\":true,\"email\":false}]}").statusCode()).isEqualTo(200);
        sent();
        queue.deliver();
        assertThat(noticePushes(p.endpoint())).hasSize(1);
        assertThat(emailsTo(f.email())).isZero();
        assertThat(app("DELETE", "/v1/family/devices/" + works.id(), f.token(), null).statusCode()).isEqualTo(204);
        pushes.failing.add(p.endpoint());
        sent();
        queue.deliver();
        assertThat(emailsTo(f.email())).isZero();
        for (int i = 0; i < 24 && emailsTo(f.email()) == 0; i++) {
            later(Duration.ofHours(1).plusSeconds(1));
            queue.deliver();
        }
        assertThat(emailsTo(f.email())).isEqualTo(1);
        // Once: it is not told again.
        later(Duration.ofHours(2));
        queue.deliver();
        assertThat(emailsTo(f.email())).isEqualTo(1);

        // And if while it waits the service says that the phone is gone.
        sent();
        queue.deliver();
        assertThat(emailsTo(f.email())).isEqualTo(1);
        pushes.failing.clear();
        pushes.gone.add(p.endpoint());
        later(Duration.ofMinutes(5));
        queue.deliver();
        queue.deliver();
        assertThat(emailsTo(f.email())).isEqualTo(2);
        assertThat(devices(f.account())).isZero();
    }

    // --- «Un scouter de Lobatos no puede enviar a Tropa» and the other permissions ----------------------------------

    @Test
    void only_a_scouter_of_that_section_can_send_to_it() throws Exception {
        // Carmen is a scouter of Drago's cubs, not of its troop.
        problem(send(kraalSession("carmen", DRAGO), Ids.newId(), SeedData.section("drago", "troop"), TEXT), 403, "forbidden");
        // Raúl is of Brezo's troop, not of its cubs. The coordinator of the group, the secretary and a family are of none.
        for (String key : List.of("raul", "marta", "pablo", "elena", "ana")) {
            problem(send(kraalSession(key, BREZO), Ids.newId(), CUBS, TEXT), 403, "forbidden");
        }
        for (String key : List.of("marta", "pablo", "elena", "ana")) {
            problem(send(kraalSession(key, BREZO), Ids.newId(), TROOP, TEXT), 403, "forbidden");
        }
        problem(send(kraalSession("irene", BREZO), Ids.newId(), Ids.newId(), TEXT), 403, "forbidden");
        // The troop's coordinator can.
        ok(send(kraalSession("irene", BREZO), Ids.newId(), TROOP, TEXT));
    }

    @Test
    void the_audiences_are_those_of_the_sections_one_can_send_to_and_match_what_is_sent() throws Exception {
        family(ALL_RIGHTS);
        family(WITHOUT_NOTICES);
        JsonNode a = ok(get("/v1/kraal/notice-audiences", kraalSession("raul", BREZO))).path("sections");
        assertThat(a).hasSize(1);
        assertThat(a.get(0).path("section").path("id").asString()).isEqualTo(TROOP.toString());
        assertThat(a.get(0).path("membersNotReached").asInt()).isPositive();
        JsonNode sent = totals(sent());
        for (String field : List.of("families", "recipients", "membersNotReached")) {
            assertThat(sent.path(field).asInt()).as(field).isEqualTo(a.get(0).path(field).asInt());
        }
        // Ana and Javier are one family with two accounts.
        assertThat(sent.path("families").asInt()).isLessThan(sent.path("recipients").asInt());
        for (String key : List.of("marta", "pablo", "elena", "ana")) {
            problem(get("/v1/kraal/notice-audiences", kraalSession(key, BREZO)), 403, "forbidden");
        }
    }

    @Test
    void the_kraal_that_follows_the_section_sees_its_notices_and_nobody_else() throws Exception {
        UUID id = sent();
        for (String key : List.of("raul", "irene", "marta")) {
            assertThat(ids(ok(get("/v1/kraal/notices", kraalSession(key, BREZO))).path("notices"))).contains(id.toString());
            ok(get("/v1/kraal/notices/" + id, kraalSession(key, BREZO)));
        }
        for (String key : List.of("pablo", "elena", "ana")) {
            problem(get("/v1/kraal/notices", kraalSession(key, BREZO)), 403, "forbidden");
            problem(get("/v1/kraal/notices/" + id, kraalSession(key, BREZO)), 404, "not-found");
        }
    }

    @Test
    void a_notice_with_wrong_data_is_refused_field_by_field() throws Exception {
        String raul = kraalSession("raul", BREZO);
        for (String text : List.of("", "   ", "x".repeat(2001), "a\\u0000b")) {
            assertThat(problem(send(raul, Ids.newId(), TROOP, text), 400, "invalid-request").path("fields").toString()).contains("text");
        }
        ok(send(raul, Ids.newId(), TROOP, "x".repeat(2000)));
        assertThat(problem(submit("POST", "/v1/kraal/notices", raul, "{}"), 400, "invalid-request").path("fields").toString())
                .contains("id").contains("sectionId").contains("text");
    }

    @Test
    void a_notice_that_nobody_would_receive_is_not_sent() throws Exception {
        // Drago's troop has no members: Carmen is made its scouter for a moment.
        UUID empty = SeedData.section("drago", "troop");
        List<Tuple> scouter = List.of(Tuple.of(FgaObject.account(SeedData.accountId("carmen")), Relations.SCOUTER, FgaObject.section(empty)));
        permissions.grant(scouter);
        try {
            String carmen = kraalSession("carmen", DRAGO);
            UUID id = Ids.newId();
            problem(send(carmen, id, empty, TEXT), 409, "notice-without-recipients");
            assertThat(sql("select id from activities.notice where id = '" + id + "'")).isEmpty();
            assertThat(ok(get("/v1/kraal/notice-audiences", carmen)).path("sections").toString()).contains("\"recipients\":0");
        } finally {
            permissions.withdraw(scouter);
        }
    }

    @Test
    void every_operation_needs_a_session_and_the_kraals_the_second_factor() throws Exception {
        UUID id = Ids.newId();
        for (String[] r : new String[][] {{"GET", "/v1/family/notices"}, {"GET", "/v1/family/notices/" + id},
                {"POST", "/v1/family/notices/" + id + "/read"}, {"PUT", "/v1/family/devices/" + id}, {"DELETE", "/v1/family/devices/" + id},
                {"GET", "/v1/kraal/notice-audiences"}, {"GET", "/v1/kraal/notices"}, {"POST", "/v1/kraal/notices"},
                {"GET", "/v1/kraal/notices/" + id}}) {
            assertThat(app(r[0], r[1], null, null).statusCode()).as(r[0] + " " + r[1]).isEqualTo(401);
        }
        String oneFactor = familySession("raul", BREZO);
        for (String path : List.of("/v1/kraal/notice-audiences", "/v1/kraal/notices", "/v1/kraal/notices/" + SEEDED_BREZO)) {
            assertThat(get(path, oneFactor).statusCode()).as(path).isEqualTo(403);
        }
        assertThat(send(oneFactor, id, TROOP, TEXT).statusCode()).isEqualTo(403);
    }

    // --- Isolation between groups -----------------------------------------------------------------------------------

    @Test
    void from_another_group_nothing_is_seen_read_or_sent() throws Exception {
        // A family of Drago, and Carmen, who belongs to both, with the wrong group active.
        String ivan = familySession("ivan", DRAGO);
        problem(app("GET", "/v1/family/notices/" + SEEDED_BREZO, ivan, null), 404, "not-found");
        problem(app("POST", "/v1/family/notices/" + SEEDED_BREZO + "/read", ivan, null), 404, "not-found");
        problem(app("GET", "/v1/family/notices?before=" + SEEDED_BREZO, ivan, null), 404, "not-found");
        problem(app("GET", "/v1/family/notices?memberId=" + LUCIA, ivan, null), 404, "not-found");
        assertThat(ids(ok(app("GET", "/v1/family/notices", ivan, null)).path("notices"))).contains(SEEDED_DRAGO.toString())
                .doesNotContain(SEEDED_BREZO.toString());

        String tomas = kraalSession("tomas", DRAGO);
        problem(get("/v1/kraal/notices/" + SEEDED_BREZO, tomas), 404, "not-found");
        problem(get("/v1/kraal/notices?before=" + SEEDED_BREZO, tomas), 404, "not-found");
        assertThat(ids(ok(get("/v1/kraal/notices", tomas)).path("notices"))).contains(SEEDED_DRAGO.toString())
                .doesNotContain(SEEDED_BREZO.toString());

        String carmenInBrezo = kraalSession("carmen", BREZO);
        problem(send(carmenInBrezo, Ids.newId(), DRAGO_CUBS, TEXT), 403, "forbidden");
        problem(get("/v1/kraal/notice-audiences", carmenInBrezo), 403, "forbidden");
        problem(get("/v1/kraal/notices", carmenInBrezo), 403, "forbidden");
        problem(get("/v1/kraal/notices/" + SEEDED_DRAGO, carmenInBrezo), 404, "not-found");
        assertThat(read(get("/v1/kraal/notice-audiences", kraalSession("carmen", DRAGO))).path("sections").get(0).path("section")
                .path("id").asString()).isEqualTo(DRAGO_CUBS.toString());
    }

    @Test
    void a_notice_of_one_group_queues_nothing_in_the_other() throws Exception {
        UUID id = Ids.newId();
        ok(send(kraalSession("carmen", DRAGO), id, DRAGO_CUBS, TEXT));
        queue.deliver();
        assertThat(sql("select distinct tenant_id::text from activities.notification where reference_id = '" + id + "'"))
                .containsExactly(DRAGO.toString());
        assertThat(sql("select account_id::text from activities.notice_recipient where notice_id = '" + id + "'"))
                .containsExactly(SeedData.accountId("ivan").toString());
        assertThat(as("activities_app", BREZO, null, "select count(*) from activities.notice where id = '" + id + "'")).isEqualTo("0");
        assertThat(as("activities_app", null, null, "select count(*) from activities.notification")).isEqualTo("0");
    }

    @Test
    void a_phone_is_only_seen_and_removed_by_its_account() throws Exception {
        Family f = family(ALL_RIGHTS);
        Phone p = phone(f.token());
        assertThat(app("DELETE", "/v1/family/devices/" + p.id(), familySession("ivan", DRAGO), null).statusCode()).isEqualTo(204);
        assertThat(devices(f.account())).isEqualTo(1);
        String count = "select count(*) from activities.device where id = '" + p.id() + "'";
        assertThat(as("activities_app", null, f.account(), count)).isEqualTo("1");
        assertThat(as("activities_app", BREZO, SeedData.accountId("ivan"), count)).isEqualTo("0");
        assertThat(as("activities_app", BREZO, null, count)).isEqualTo("0");
    }

    String as(String role, UUID group, UUID account, String sql) throws Exception {
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), role, role); Statement s = c.createStatement()) {
            s.execute("select set_config('app.tenant_id', '" + (group == null ? "" : group) + "', false), set_config('app.account_id', '"
                    + (account == null ? "" : account) + "', false)");
            try (ResultSet rs = s.executeQuery(sql)) {
                rs.next();
                return rs.getString(1);
            }
        }
    }

    // --- Local environment -------------------------------------------------------------------------------------------

    @Test
    void the_local_environment_shows_the_pushes_a_phone_would_have_received() throws Exception {
        Family f = family(ALL_RIGHTS);
        Phone p = phone(f.token());
        UUID id = sent();
        queue.deliver();
        JsonNode r = ok(get("/v1/dev/pushes?endpoint=" + p.endpoint(), null)).path("pushes");
        assertThat(r).hasSize(1);
        assertThat(r.get(0).path("data").path("referenceId").asString()).isEqualTo(id.toString());
        assertThat(ok(get("/v1/dev/pushes?endpoint=other", null)).path("pushes")).isEmpty();
    }
}
