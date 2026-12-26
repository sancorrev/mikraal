package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Tuple;
import app.mikraal.activities.api.NotificationQueue;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.SyntheticGroupTest;
import app.mikraal.app.testing.SyntheticGroups;
import app.mikraal.app.testing.SyntheticGroups.Adult;
import app.mikraal.app.testing.SyntheticGroups.Family;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.app.testing.TestSetup;
import app.mikraal.app.testing.Tokens;
import app.mikraal.groups.api.ComingOfAgeReview;
import app.mikraal.groups.api.FamilyReminders;
import app.mikraal.groups.api.RoundTurnover;
import app.mikraal.platform.clock.AdjustableClock;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.EventConsumer;
import app.mikraal.platform.outbox.EventReceived;
import app.mikraal.platform.push.PushChannel.Push;
import app.mikraal.platform.testing.TestDatabase;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/**
 * Package 11, second part: what the other modules' events tell on their own, each account's preferences, grouping,
 * quiet hours, the reminders of the calendar and the purge. On whole made-up groups, with the clock at noon unless the
 * hour is the point. Made-up data only.
 */
class AutomaticNotificationsTest extends SyntheticGroupTest {

    static final ZoneId CANARY = ZoneId.of("Atlantic/Canary");
    static final UUID BREZO = SeedData.group("brezo");
    static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    static final String CONSUMER = "activities.automatic-notifications";
    static final String PREFERENCES = "/v1/family/notification-preferences";

    @Autowired
    NotificationQueue queue;
    @Autowired
    FamilyReminders reminders;
    @Autowired
    RoundTurnover turnover;
    @Autowired
    ComingOfAgeReview comingOfAge;
    @Autowired
    List<EventConsumer> consumers;
    @Autowired
    TestSetup.RecordingEmail emails;
    @Autowired
    TestSetup.RecordingPush pushes;

    final List<Group> created = new ArrayList<>();

    @BeforeEach
    void noon() {
        goTo(today(MADRID), MADRID);
    }

    @AfterEach
    void forget() throws Exception {
        ((AdjustableClock) clock).reset();
        pushes.failing.clear();
        emails.failing.clear();
        SyntheticGroups.remove(created);
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    Group group(int families) throws Exception {
        return group(families, today(MADRID).plusDays(10), MADRID);
    }

    Group group(int families, LocalDate start, ZoneId zone) throws Exception {
        Group g = SyntheticGroups.create(permissions, 1, families, start, zone).get(0);
        created.add(g);
        return g;
    }

    String mother(Group g, int i) throws Exception {
        return session(g.families().get(i).mother(), g.id());
    }

    String email(Group g, int i) {
        return g.families().get(i).mother().email();
    }

    /** Registers a phone and returns its token. */
    String phone(String session) throws Exception {
        String token = "auto-" + UUID.randomUUID();
        assertThat(app("PUT", "/v1/family/devices/" + Ids.newId(), session, "{\"platform\":\"android\",\"token\":\"" + token + "\"}")
                .statusCode()).isEqualTo(204);
        return token;
    }

    void later(Duration d) {
        ((AdjustableClock) clock).set(clock.instant().plus(d));
    }

    void events() {
        while (dispatcher.dispatch() > 0) {
            // Until none is left.
        }
    }

    void send() {
        while (queue.deliver() > 0) {
            // Until nothing is due.
        }
    }

    /** The events are handled, the grouping minutes go by and what is due leaves. */
    void flow() {
        events();
        later(Duration.ofMinutes(4));
        send();
    }

    /** As the superuser: it sees every group. */
    static List<String> all(String sql) throws Exception {
        try (Connection c = TestDatabase.superuser(TestDatabase.url()); Statement s = c.createStatement()) {
            List<String> r = new ArrayList<>();
            if (s.execute(sql)) {
                try (ResultSet rs = s.getResultSet()) {
                    while (rs.next()) {
                        r.add(rs.getString(1));
                    }
                }
            }
            return r;
        }
    }

    static List<String> outcomes(Adult who, String kind) throws Exception {
        return all("select distinct coalesce(d.outcome, d.status) from activities.notification n join activities.notification_delivery d"
                + " on d.notification_id = n.id where n.account_id = '" + who.account() + "' and n.kind = '" + kind + "'");
    }

    static String kinds(Adult who) throws Exception {
        return String.join(",", all("select kind from activities.notification where account_id = '" + who.account() + "' order by kind"));
    }

    static UUID type(Group g) throws Exception {
        return UUID.fromString(all("select id from groups.document_type where tenant_id = '" + g.id() + "' and answer_kind = 'acknowledge'"
                + " and mandatory order by id limit 1").get(0));
    }

    /** The secretary creates a document to provide, reviewed by the section coordination. */
    UUID provided(Group g, String category, String validity, boolean mandatory) throws Exception {
        UUID id = Ids.newId();
        ok(submit("POST", "/v1/kraal/document-types", session(g.secretary(), g.id()), "{\"id\":\"" + id
                + "\",\"name\":\"Certificado inventado\",\"explanation\":\"Prueba\",\"documentClass\":\"provide\",\"category\":\""
                + category + "\",\"appliesTo\":{\"allSections\":true},\"reviewer\":\"section_coordinator\",\"validity\":\"" + validity
                + "\",\"mandatory\":" + mandatory + "}"));
        return id;
    }

    UUID deliverDocument(String token, UUID member, UUID type) throws Exception {
        byte[] pdf = "%PDF-1.4\n%Inventado\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);
        UUID file = Ids.newId();
        JsonNode upload = ok(app("POST", "/v1/family/files", token, "{\"id\":\"" + file + "\",\"memberId\":\"" + member
                + "\",\"documentTypeId\":\"" + type + "\",\"mimeType\":\"application/pdf\",\"size\":" + pdf.length + ",\"name\":\"a.pdf\"}"));
        HttpRequest.Builder put = HttpRequest.newBuilder(URI.create(upload.path("uploadUrl").asString()))
                .PUT(HttpRequest.BodyPublishers.ofByteArray(pdf));
        upload.path("headers").properties().forEach(e -> put.header(e.getKey(), e.getValue().asString()));
        assertThat(http.send(put.build(), HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(200);
        UUID id = Ids.newId();
        ok(app("POST", "/v1/family/change-requests", token, "{\"id\":\"" + id + "\",\"memberId\":\"" + member
                + "\",\"documentTypeId\":\"" + type + "\",\"fileIds\":[\"" + file + "\"]}"));
        return id;
    }

    UUID sendHealth(String token, UUID member) throws Exception {
        JsonNode d = ok(app("GET", "/v1/family/children/" + member + "/health", token, null)).path("declaration");
        UUID id = Ids.newId();
        ok(app("POST", "/v1/family/children/" + member + "/health/change-requests", token, "{\"id\":\"" + id + "\",\"content\":"
                + "{\"allergies\":{\"answer\":\"yes\",\"items\":[{\"what\":\"Alergia-inventada\"}]},\"medication\":{\"answer\":\"yes\",\"items\":[{\"name\":\"Jarabe inventado\",\"dose\":\"5 ml\",\"schedule\":\"Noche\",\"carriesIt\":true}]},"
                + "\"diet\":{\"answer\":\"no\"},\"conditions\":{\"answer\":\"no\"},\"observations\":{\"answer\":\"no\"},"
                + "\"emergencyContacts\":[{\"name\":\"Contacto inventado\",\"phone\":\"600000001\",\"relationship\":\"abuela\"}]},"
                + "\"declaration\":{\"version\":\"" + d.path("version").asString() + "\",\"language\":\"" + d.path("language").asString()
                + "\",\"wording\":\"" + d.path("wording").asString() + "\",\"sha256\":\"" + d.path("sha256").asString() + "\"}}"));
        return id;
    }

    UUID sendData(String token, UUID member, String field, String value) throws Exception {
        UUID id = Ids.newId();
        ok(app("POST", "/v1/family/children/" + member + "/data-change-requests", token, "{\"id\":\"" + id + "\",\"fields\":[\"" + field
                + "\"],\"before\":{},\"value\":{\"" + field + "\":\"" + value + "\"}}"));
        return id;
    }

    void resolveData(Group g, UUID request, String decision) throws Exception {
        ok(submit("POST", "/v1/kraal/data-change-requests/" + request + "/resolve", session(g.secretary(), g.id()),
                "{\"decisions\":[" + decision + "]}"));
    }

    void askFor(Group g, UUID type, UUID... members) throws Exception {
        ok(submit("POST", "/v1/kraal/document-requests", session(g.coordinator(), g.id()), "{\"id\":\"" + Ids.newId()
                + "\",\"documentTypeId\":\"" + type + "\",\"memberIds\":[" + String.join(",",
                java.util.Arrays.stream(members).map(m -> "\"" + m + "\"").toList()) + "]}"));
    }

    UUID openPeriod(Group g, LocalDate deadline) throws Exception {
        UUID id = Ids.newId();
        ok(submit("POST", "/v1/kraal/update-periods", session(g.secretary(), g.id()), "{\"id\":\"" + id
                + "\",\"sectionIds\":[],\"deadline\":\"" + deadline + "\",\"message\":\"Mensaje inventado\"}"));
        return id;
    }

    JsonNode prefer(String token, String type, boolean push, boolean email) throws Exception {
        return ok(app("PUT", PREFERENCES, token, "{\"preferences\":[{\"type\":\"" + type + "\",\"push\":" + push + ",\"email\":" + email + "}]}"));
    }

    static String shown(EmailChannel.Email e) {
        return e.subject() + "\n" + e.text();
    }

    // --- A resolved request says the same whatever it was --------------------------------------------------------

    @Test
    void the_answer_about_a_health_record_reads_the_same_as_any_other() throws Exception {
        Group g = group(5);
        UUID certificate = provided(g, "medical", "round", true);
        List<String> phones = new ArrayList<>();
        List<UUID> requests = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            String token = mother(g, i);
            phones.add(phone(token));
            UUID member = g.families().get(i).stays();
            requests.add(switch (i) {
                case 0, 1 -> sendHealth(token, member);
                case 2 -> deliverDocument(token, member, certificate);
                default -> sendData(token, member, "phone", "600 200 200");
            });
        }
        flow();
        String cubs = session(g.cubsCoordinator(), g.id());
        ok(submit("POST", "/v1/kraal/health-change-requests/" + requests.get(0) + "/approve", cubs, null));
        ok(submit("POST", "/v1/kraal/health-change-requests/" + requests.get(1) + "/reject", cubs, "{\"familyMessage\":\"Razón inventada\"}"));
        ok(submit("POST", "/v1/kraal/change-requests/" + requests.get(2) + "/reject", cubs, "{\"familyMessage\":\"Razón inventada\"}"));
        resolveData(g, requests.get(3), "{\"field\":\"phone\",\"decision\":\"approve\"}");
        resolveData(g, requests.get(4), "{\"field\":\"phone\",\"decision\":\"reject\",\"reason\":\"Razón inventada\"}");
        emails.sent.clear();
        flow();

        Set<String> letters = new HashSet<>();
        Set<String> screens = new HashSet<>();
        for (int i = 0; i < 5; i++) {
            assertThat(emails.to(email(g, i))).as("email " + i).hasSize(1);
            letters.add(shown(emails.to(email(g, i)).get(0)));
            assertThat(pushes.to(phones.get(i))).as("push " + i).hasSize(1);
            Push p = pushes.to(phones.get(i)).get(0);
            Map<String, String> data = new HashMap<>(p.data());
            assertThat(data.remove("referenceId")).isEqualTo(g.families().get(i).stays().toString());
            screens.add(p.title() + "|" + p.body() + "|" + new java.util.TreeMap<>(data));
        }
        assertThat(letters).hasSize(1);
        assertThat(screens).hasSize(1);
        assertThat(letters.iterator().next() + screens.iterator().next()).contains(g.name())
                .doesNotContainIgnoringCase("salud").doesNotContainIgnoringCase("documento").doesNotContainIgnoringCase("certificado")
                .doesNotContain("Razón").doesNotContain("Peque").doesNotContain("Inventado i").doesNotContainIgnoringCase("aprob")
                .doesNotContainIgnoringCase("rechaz").doesNotContain("Alergia");
        // Nor in what is stored or published: nothing tells a health one from one of data.
        assertThat(all("select distinct kind || (reference_id = any(member_ids)) || coalesce(section_id::text, '-') from activities.notification"
                + " where tenant_id = '" + g.id() + "' and kind = 'request-resolved'")).hasSize(1);
        assertThat(all("select distinct (select string_agg(k, ',' order by k) from jsonb_object_keys(envelope->'data') k) from groups.outbox"
                + " where tenant_id = '" + g.id() + "' and type = 'groups.member-request-resolved.v1'"))
                .containsExactly("changeRequestId,memberId");
        assertThat(all("select count(*) from groups.outbox where tenant_id = '" + g.id() + "' and type = 'groups.member-request-resolved.v1'"))
                .containsExactly("4");
    }

    @Test
    void a_request_the_family_withdraws_itself_tells_nothing() throws Exception {
        Group g = group(1);
        String token = mother(g, 0);
        UUID request = deliverDocument(token, g.families().get(0).stays(), provided(g, "administrative", "round", true));
        assertThat(app("POST", "/v1/family/change-requests/" + request + "/withdraw", token, null).statusCode()).isBetween(200, 204);
        flow();
        assertThat(kinds(g.families().get(0).mother())).isEmpty();
    }

    // --- The right is looked at again when it leaves --------------------------------------------------------------

    @Test
    void a_family_that_loses_the_right_while_it_waits_is_not_told() throws Exception {
        Group g = group(2);
        for (int i = 0; i < 2; i++) {
            resolveData(g, sendData(mother(g, i), g.families().get(i).stays(), "phone", "600 200 200"),
                    "{\"field\":\"phone\",\"decision\":\"approve\"}");
        }
        events();
        Family f = g.families().get(0);
        ok(submit("PUT", "/v1/kraal/members/" + f.stays() + "/guardians/" + f.mother().person() + "/rights",
                session(g.coordinator(), g.id()), "{\"rights\":[\"view\",\"documents\"],\"reason\":\"Prueba inventada\"}"));
        flow();
        assertThat(emails.to(email(g, 0))).isEmpty();
        assertThat(outcomes(f.mother(), "request-resolved")).containsExactly("no-longer-receives");
        assertThat(emails.to(email(g, 1))).hasSize(1);
        // Without it, the next one is not even queued.
        resolveData(g, sendData(mother(g, 0), f.stays(), "phone", "600 300 300"), "{\"field\":\"phone\",\"decision\":\"approve\"}");
        flow();
        assertThat(kinds(f.mother())).isEqualTo("request-resolved");
    }

    @Test
    void whoever_applies_is_told_at_their_address_and_nothing_once_they_withdraw() throws Exception {
        List<String> addresses = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            String subject = UUID.randomUUID().toString();
            String address = "applicant-" + subject.substring(0, 8) + "@example.com";
            addresses.add(address);
            String token = Tokens.with(subject, sid(), Map.of("email", address, "email_verified", true));
            assertThat(submit("POST", "/v1/accounts", token, "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}")
                    .statusCode()).isEqualTo(201);
            UUID id = Ids.newId();
            ok(app("POST", "/v1/family/enrollments", token, "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO + "\",\"forWhom\":\"child\","
                    + "\"member\":{\"name\":\"Nora\",\"surnames\":\"Solicitud Inventada\",\"birthDate\":\"2013-04-04\"},\"guardians\":[{\"name\":"
                    + "\"Padre\",\"surnames\":\"Solicitud Inventada\",\"relationship\":\"father\",\"isMe\":true}],\"emergencyContact\":"
                    + "{\"name\":\"Tía\",\"phone\":\"+34 600 000 000\"}}"));
            ok(app("POST", "/v1/family/enrollments/" + id + "/submit", token, null));
            events();
            if (i == 1) {
                assertThat(app("POST", "/v1/family/enrollments/" + id + "/withdraw", token, null).statusCode()).isBetween(200, 204);
            }
        }
        flow();
        assertThat(emails.to(addresses.get(0))).hasSize(1);
        assertThat(shown(emails.to(addresses.get(0)).get(0))).contains("solicitud").doesNotContain("Nora").doesNotContain("Inventada");
        assertThat(emails.to(addresses.get(1))).isEmpty();
    }

    @Test
    void the_coordination_of_the_section_is_told_there_is_something_to_review_while_there_is() throws Exception {
        Group g = group(3);
        String phone = phone(session(g.cubsCoordinator(), g.id()));
        UUID first = sendHealth(mother(g, 0), g.families().get(0).stays());
        flow();
        List<EmailChannel.Email> sent = emails.to(g.cubsCoordinator().email());
        assertThat(sent).hasSize(1);
        assertThat(shown(sent.get(0))).contains(g.name()).doesNotContainIgnoringCase("salud").doesNotContainIgnoringCase("ficha")
                .doesNotContain("Peque").doesNotContain("Manada");
        // By email only, and to nobody else: neither the other section's nor the secretary.
        assertThat(pushes.to(phone)).isEmpty();
        assertThat(emails.to(g.troopCoordinator().email())).isEmpty();
        assertThat(emails.to(g.secretary().email())).isEmpty();
        assertThat(emails.to(g.coordinator().email())).isEmpty();

        // Reviewed before it leaves: nothing to tell.
        UUID second = sendHealth(mother(g, 1), g.families().get(1).stays());
        events();
        for (UUID r : List.of(first, second)) {
            ok(submit("POST", "/v1/kraal/health-change-requests/" + r + "/approve", session(g.cubsCoordinator(), g.id()), null));
        }
        flow();
        assertThat(emails.to(g.cubsCoordinator().email())).hasSize(1);

        // No longer the coordinator when it leaves: nothing either.
        sendHealth(mother(g, 2), g.families().get(2).stays());
        events();
        permissions.withdraw(List.of(Tuple.of(FgaObject.account(g.cubsCoordinator().account()), Relations.COORDINATOR,
                FgaObject.section(g.cubs()))));
        flow();
        assertThat(emails.to(g.cubsCoordinator().email())).hasSize(1);
        assertThat(outcomes(g.cubsCoordinator(), "review-needed")).contains("no-longer-coordinates", "no-longer-needed", "sent");
    }

    @Test
    void a_section_without_coordinator_is_the_group_coordinations() throws Exception {
        Group g = group(1);
        all("update groups.position set valid_to = now() - interval '1 day' where tenant_id = '" + g.id() + "' and section_id = '" + g.cubs() + "'");
        sendHealth(mother(g, 0), g.families().get(0).stays());
        flow();
        assertThat(emails.to(g.cubsCoordinator().email())).isEmpty();
        assertThat(emails.to(g.coordinator().email())).hasSize(1);
    }

    @Test
    void a_birth_date_that_leaves_the_member_out_of_their_section_is_told_to_its_coordination() throws Exception {
        Group g = group(2);
        LocalDate older = LocalDate.of(g.start().getYear() - 14, 3, 3);
        resolveData(g, sendData(mother(g, 0), g.families().get(0).stays(), "birthDate", older.toString()),
                "{\"field\":\"birthDate\",\"decision\":\"approve\"}");
        flow();
        assertThat(emails.to(g.cubsCoordinator().email())).hasSize(1);
        assertThat(shown(emails.to(g.cubsCoordinator().email()).get(0))).contains("sección").doesNotContain("Peque")
                .doesNotContain(String.valueOf(older.getYear()));
        // Another that stays inside tells the coordination nothing.
        resolveData(g, sendData(mother(g, 1), g.families().get(1).stays(), "birthDate", LocalDate.of(g.start().getYear() - 10, 4, 4).toString()),
                "{\"field\":\"birthDate\",\"decision\":\"approve\"}");
        flow();
        assertThat(emails.to(g.cubsCoordinator().email())).hasSize(1);
    }

    // --- What there is to do, with its date of now ----------------------------------------------------------------

    @Test
    void the_renewal_is_told_with_the_deadline_of_now_not_the_events() throws Exception {
        Group g = group(1);
        LocalDate before = g.start().plusDays(5);
        String phone = phone(mother(g, 0));
        openRenewal(g);
        events();
        ok(submit("PUT", "/v1/kraal/rounds/" + g.planned() + "/renewal-deadline", session(g.coordinator(), g.id()),
                "{\"renewalDeadline\":\"" + before.plusDays(9) + "\"}"));
        flow();
        assertThat(emails.to(email(g, 0))).hasSize(1);
        assertThat(shown(emails.to(email(g, 0)).get(0))).contains(DAY.format(before.plusDays(9))).doesNotContain(DAY.format(before));
        Push p = pushes.to(phone).get(0);
        assertThat(p.body()).contains(DAY.format(before.plusDays(9)));
        assertThat(p.data()).containsEntry("screen", "renewal").containsEntry("referenceId", g.planned().toString())
                .containsEntry("groupId", g.id().toString());
    }

    @Test
    void once_the_deadline_passed_or_it_was_done_nothing_is_told() throws Exception {
        Group g = group(2);
        openRenewal(g);
        events();
        String done = mother(g, 0);
        for (UUID m : List.of(g.families().get(0).moves(), g.families().get(0).stays())) {
            ok(step(done, m, "decision", "not-continuing"));
        }
        flow();
        assertThat(emails.to(email(g, 0))).isEmpty();
        assertThat(outcomes(g.families().get(0).mother(), "renewal-opened")).containsExactly("no-longer-needed");
        assertThat(emails.to(email(g, 1))).hasSize(1);

        Group late = group(1);
        openRenewal(late);
        events();
        goTo(late.start().plusDays(6), MADRID);
        send();
        assertThat(emails.to(email(late, 0))).isEmpty();
    }

    @Test
    void a_document_asked_for_and_a_text_to_sign_reach_only_who_has_them_to_do() throws Exception {
        Group g = group(2);
        UUID type = provided(g, "administrative", "round", false);
        askFor(g, type, g.families().get(0).stays(), g.families().get(0).moves());
        flow();
        // Two children, one thing: once and without saying it is several.
        assertThat(emails.to(email(g, 0))).hasSize(1);
        assertThat(emails.to(email(g, 0)).get(0).subject()).contains("documento").doesNotContain("varias");
        assertThat(emails.to(email(g, 1))).isEmpty();

        // Delivered before it leaves: nothing.
        askFor(g, type, g.families().get(1).stays());
        events();
        deliverDocument(mother(g, 1), g.families().get(1).stays(), type);
        flow();
        assertThat(emails.to(email(g, 1))).isEmpty();

        UUID text = type(g);
        String secretary = session(g.secretary(), g.id());
        emails.sent.clear();
        for (boolean again : new boolean[] {false, true}) {
            ok(submit("POST", "/v1/kraal/document-types/" + text + "/versions", secretary, "{\"id\":\"" + Ids.newId()
                    + "\",\"requiresNewSignature\":" + again + ",\"texts\":[{\"language\":\"es-ES\",\"guardian\":\"Texto inventado\","
                    + "\"adult\":\"Texto inventado\",\"onBehalf\":\"Texto inventado\"}]}"));
            flow();
            // A corrected typo asks for nothing.
            assertThat(emails.to(email(g, 0))).hasSize(again ? 1 : 0);
        }
        assertThat(shown(emails.to(email(g, 0)).get(0))).contains("firm").doesNotContain("Texto inventado");
    }

    // --- Quiet hours ----------------------------------------------------------------------------------------------

    @Test
    void nothing_automatic_leaves_at_night_by_each_groups_clock() throws Exception {
        LocalDate day = today(MADRID);
        Group madrid = group(1);
        Group canary = group(1, day.plusDays(10), CANARY);
        goTo(day, MADRID, 22, 5);
        openRenewal(madrid);
        openRenewal(canary);
        flow();
        // 22:09 in Madrid, 21:09 in the islands.
        assertThat(emails.to(email(madrid, 0))).isEmpty();
        assertThat(emails.to(email(canary, 0))).hasSize(1);
        assertThat(all("select distinct attempts from activities.notification_delivery where tenant_id = '" + madrid.id() + "'"))
                .containsExactly("0");
        goTo(day.plusDays(1), MADRID, 7, 59);
        send();
        assertThat(emails.to(email(madrid, 0))).isEmpty();
        goTo(day.plusDays(1), MADRID, 8, 0);
        send();
        assertThat(emails.to(email(madrid, 0))).hasSize(1);

        goTo(day.plusDays(1), CANARY, 22, 5);
        openPeriod(canary, day.plusDays(8));
        flow();
        goTo(day.plusDays(2), CANARY, 7, 59);
        send();
        assertThat(emails.to(email(canary, 0))).hasSize(1);
        goTo(day.plusDays(2), CANARY, 8, 0);
        send();
        assertThat(emails.to(email(canary, 0))).hasSize(2);
    }

    @Test
    void the_night_the_clock_changes_it_also_leaves_at_eight() throws Exception {
        for (ZoneId zone : List.of(MADRID, CANARY)) {
            LocalDate changes = zone.getRules().nextTransition(clock.instant()).getInstant().atZone(zone).toLocalDate();
            goTo(changes.minusDays(1), zone);
            Group g = group(1, changes.plusDays(10), zone);
            goTo(changes.minusDays(1), zone, 23, 0);
            openRenewal(g);
            flow();
            goTo(changes, zone, 7, 59);
            send();
            assertThat(emails.to(email(g, 0))).as(zone.getId()).isEmpty();
            goTo(changes, zone, 8, 0);
            send();
            assertThat(emails.to(email(g, 0))).as(zone.getId()).hasSize(1);
        }
    }

    @Test
    void what_a_scouter_writes_leaves_at_any_hour_and_at_once() throws Exception {
        Group g = group(1);
        goTo(today(MADRID), MADRID, 23, 30);
        notice(g);
        send();
        assertThat(emails.to(email(g, 0))).hasSize(1);
    }

    UUID notice(Group g) throws Exception {
        UUID id = Ids.newId();
        ok(submit("POST", "/v1/kraal/notices", session(g.cubsCoordinator(), g.id()), "{\"id\":\"" + id + "\",\"sectionId\":\"" + g.cubs()
                + "\",\"text\":\"Aviso inventado\"}"));
        return id;
    }

    // --- Once ------------------------------------------------------------------------------------------------------

    @Test
    void the_same_event_again_tells_nothing_twice() throws Exception {
        Group g = group(1);
        Adult mother = g.families().get(0).mother();
        String phone = phone(mother(g, 0));
        openRenewal(g);
        openPeriod(g, today(MADRID).plusDays(5));
        sendHealth(mother(g, 0), g.families().get(0).stays());
        askFor(g, provided(g, "administrative", "round", true), g.families().get(0).stays());
        flow();
        int before = emails.sent.size();
        List<String> kinds = List.of(kinds(mother), kinds(g.cubsCoordinator()));
        assertThat(kinds).containsExactly("document-requested,renewal-opened,update-period-opened", "review-needed");

        // Not marked as delivered: the consumer recognizes the event.
        all("update groups.outbox set delivered_at = null where tenant_id = '" + g.id() + "'");
        flow();
        // Nor recorded as processed, before and after its notification left: the key of what it tells.
        for (int i = 0; i < 2; i++) {
            all("delete from activities.processed_events where tenant_id = '" + g.id() + "'");
            all("update groups.outbox set delivered_at = null where tenant_id = '" + g.id() + "'");
            flow();
        }
        assertThat(List.of(kinds(mother), kinds(g.cubsCoordinator()))).isEqualTo(kinds);
        assertThat(emails.sent).hasSize(before);
        assertThat(pushes.to(phone)).hasSize(1);
    }

    @Test
    void two_instances_at_once_neither_repeat_nor_split_what_goes_together() throws Exception {
        Group g = group(1);
        String phone = phone(mother(g, 0));
        openRenewal(g);
        openPeriod(g, today(MADRID).plusDays(5));
        events();
        later(Duration.ofMinutes(4));
        List<CompletableFuture<Integer>> at = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            at.add(CompletableFuture.supplyAsync(queue::deliver));
        }
        at.forEach(CompletableFuture::join);
        send();
        assertThat(pushes.to(phone)).hasSize(1);
        assertThat(emails.to(email(g, 0))).hasSize(1);
    }

    // --- Grouping --------------------------------------------------------------------------------------------------

    @Test
    void several_about_the_same_topic_leave_as_one_and_a_retry_repeats_that_same_one() throws Exception {
        Group g = group(1);
        String token = mother(g, 0);
        String phone = phone(token);
        openRenewal(g);
        events();
        later(Duration.ofMinutes(2));
        openPeriod(g, today(MADRID).plusDays(5));
        // Another topic: it does not mix.
        resolveData(g, sendData(token, g.families().get(0).stays(), "phone", "600 200 200"), "{\"field\":\"phone\",\"decision\":\"approve\"}");
        events();
        send();
        assertThat(emails.to(email(g, 0))).isEmpty();
        pushes.failing.add(phone);
        later(Duration.ofMinutes(2));
        send();
        assertThat(emails.to(email(g, 0))).hasSize(1);
        assertThat(emails.to(email(g, 0)).get(0).subject()).contains("varias novedades").contains(g.name());

        // While the push waits to be retried, something else of the topic arrives.
        pushes.failing.clear();
        askFor(g, provided(g, "administrative", "round", true), g.families().get(0).stays());
        flow();
        List<Push> sent = pushes.to(phone);
        assertThat(sent.stream().map(p -> p.data().get("kind")).toList())
                .containsExactlyInAnyOrder("several", "request-resolved", "document-requested");
        Push several = sent.stream().filter(p -> "several".equals(p.data().get("kind"))).findFirst().orElseThrow();
        assertThat(several.data()).containsEntry("screen", "home").containsEntry("groupId", g.id().toString()).doesNotContainKey("referenceId");
        assertThat(sent.stream().map(Push::id).distinct().count()).isEqualTo(3);
        assertThat(emails.to(email(g, 0))).hasSize(3);
    }

    // --- Preferences -----------------------------------------------------------------------------------------------

    static String preference(JsonNode r, String type) {
        for (JsonNode p : r.path("preferences")) {
            if (type.equals(p.path("type").asString())) {
                return p.path("push").asBoolean() + "/" + p.path("email").asBoolean() + "/" + p.path("canSilence").asBoolean();
            }
        }
        throw new AssertionError(type);
    }

    @Test
    void preferences_start_with_both_channels_and_change_type_by_type() throws Exception {
        Group g = group(2);
        String token = mother(g, 0);
        JsonNode first = ok(app("GET", PREFERENCES, token, null));
        List<String> types = new ArrayList<>();
        first.path("preferences").forEach(p -> types.add(p.path("type").asString()));
        assertThat(types).containsExactly("notices", "resolutions", "requests", "reminders", "membership");
        for (String t : types) {
            assertThat(preference(first, t)).isEqualTo("true/true/" + "reminders".equals(t));
        }
        JsonNode changed = ok(app("PUT", PREFERENCES, token, "{\"preferences\":[{\"type\":\"reminders\",\"push\":false,\"email\":false},"
                + "{\"type\":\"notices\",\"push\":true,\"email\":false}]}"));
        assertThat(preference(changed, "reminders")).isEqualTo("false/false/true");
        assertThat(preference(changed, "notices")).isEqualTo("true/false/false");
        assertThat(preference(changed, "requests")).isEqualTo("true/true/false");
        assertThat(ok(app("GET", PREFERENCES, token, null))).isEqualTo(changed);
        assertThat(prefer(token, "notices", true, false)).isEqualTo(changed);
        // The account's: the same without an active group, and nobody else's.
        String noGroup = Tokens.of(g.families().get(0).mother().subject(), sid());
        assertThat(ok(app("GET", PREFERENCES, noGroup, null))).isEqualTo(changed);
        assertThat(ok(app("GET", PREFERENCES, mother(g, 1), null))).isEqualTo(first);
        String mine = "select count(*) from activities.notification_preference";
        assertThat(asActivities(g.families().get(0).mother().account(), mine)).isEqualTo("2");
        assertThat(asActivities(g.families().get(1).mother().account(), mine)).isEqualTo("0");
        assertThat(asActivities(null, mine)).isEqualTo("0");
    }

    static String asActivities(UUID account, String sql) throws Exception {
        try (Connection c = java.sql.DriverManager.getConnection(TestDatabase.url(), "activities_app", "activities_app");
             Statement s = c.createStatement()) {
            s.execute("select set_config('app.account_id', '" + (account == null ? "" : account) + "', false)");
            try (ResultSet rs = s.executeQuery(sql)) {
                rs.next();
                return rs.getString(1);
            }
        }
    }

    @Test
    void only_the_reminders_can_be_silenced_and_a_wrong_change_saves_nothing() throws Exception {
        Group g = group(1);
        String token = mother(g, 0);
        for (String t : List.of("notices", "resolutions", "requests", "membership")) {
            JsonNode p = problem(app("PUT", PREFERENCES, token, "{\"preferences\":[{\"type\":\"reminders\",\"push\":false,\"email\":false},"
                    + "{\"type\":\"" + t + "\",\"push\":false,\"email\":false}]}"), 400, "notification-channel-required");
            assertThat(p.path("types").get(0).asString()).isEqualTo(t);
        }
        for (String bad : List.of("{}", "{\"preferences\":[]}", "{\"preferences\":[null]}",
                "{\"preferences\":[{\"type\":\"review\",\"push\":true,\"email\":true}]}",
                "{\"preferences\":[{\"push\":true,\"email\":true}]}",
                "{\"preferences\":[{\"type\":\"reminders\",\"push\":true}]}",
                "{\"preferences\":[{\"type\":\"reminders\",\"push\":true,\"email\":true},{\"type\":\"reminders\",\"push\":true,\"email\":false}]}")) {
            problem(app("PUT", PREFERENCES, token, bad), 400, "invalid-request");
        }
        assertThat(preference(ok(app("GET", PREFERENCES, token, null)), "reminders")).isEqualTo("true/true/true");
        problem(app("GET", PREFERENCES, null, null), 401, "unauthenticated");
        problem(app("PUT", PREFERENCES, null, "{\"preferences\":[]}"), 401, "unauthenticated");
    }

    @Test
    void each_channel_is_the_chosen_one_when_it_leaves_and_what_cannot_be_silenced_always_arrives() throws Exception {
        Group g = group(4);
        String[] tokens = new String[4];
        for (int i = 0; i < 4; i++) {
            tokens[i] = mother(g, i);
            resolveData(g, sendData(tokens[i], g.families().get(i).stays(), "phone", "600 200 200"), "{\"field\":\"phone\",\"decision\":\"approve\"}");
        }
        events();
        // Chosen while it was waiting: it counts.
        String emailOnly = phone(tokens[0]);
        prefer(tokens[0], "resolutions", false, true);
        String pushOnly = phone(tokens[1]);
        prefer(tokens[1], "resolutions", true, false);
        prefer(tokens[2], "resolutions", true, false); // and no phone
        String otherType = phone(tokens[3]);
        prefer(tokens[3], "notices", false, true);
        flow();
        assertThat(pushes.to(emailOnly)).isEmpty();
        assertThat(emails.to(email(g, 0))).hasSize(1);
        assertThat(pushes.to(pushOnly)).hasSize(1);
        assertThat(emails.to(email(g, 1))).isEmpty();
        assertThat(emails.to(email(g, 2))).hasSize(1);
        assertThat(pushes.to(otherType)).hasSize(1);
        assertThat(emails.to(email(g, 3))).hasSize(1);
        assertThat(outcomes(g.families().get(1).mother(), "request-resolved")).containsExactlyInAnyOrder("sent", "silenced");

        // A scouter's notices follow the choice too.
        notice(g);
        send();
        assertThat(pushes.to(otherType)).hasSize(1);
        assertThat(emails.to(email(g, 3))).hasSize(2);
    }

    // --- Reminders of the calendar ----------------------------------------------------------------------------------

    @Test
    void a_week_and_a_day_before_the_deadline_whoever_has_not_finished_is_reminded_once() throws Exception {
        Group g = group(3);
        LocalDate deadline = g.start().plusDays(5);
        openRenewal(g);
        prefer(mother(g, 1), "reminders", false, false);
        String done = mother(g, 2);
        for (UUID m : List.of(g.families().get(2).moves(), g.families().get(2).stays())) {
            ok(step(done, m, "decision", "not-continuing"));
        }
        flow();
        emails.sent.clear();
        for (long before : new long[] {8, 7, 6, 2, 1, 0}) {
            goTo(deadline.minusDays(before), MADRID);
            reminders.review();
            reminders.review();
            flow();
            assertThat(emails.to(email(g, 0))).as(before + " days before").hasSize(before > 7 ? 0 : before > 1 ? 1 : 2);
        }
        assertThat(emails.to(email(g, 0)).get(0).subject()).contains("renovación sigue abierta");
        assertThat(shown(emails.to(email(g, 0)).get(0))).contains(DAY.format(deadline));
        assertThat(emails.to(email(g, 1))).isEmpty();
        assertThat(outcomes(g.families().get(1).mother(), "renewal-reminder")).containsExactly("silenced");
        assertThat(kinds(g.families().get(2).mother())).doesNotContain("reminder");
        // The kraal cannot remind the same day again.
        goTo(deadline.minusDays(1), MADRID);
        JsonNode r = ok(submit("POST", "/v1/kraal/rounds/" + g.planned() + "/remind", session(g.coordinator(), g.id()), "{}"));
        assertThat(r.path("reminded").asInt()).isZero();
        assertThat(r.path("alreadyRemindedToday").asInt()).isEqualTo(2);
    }

    @Test
    void an_update_period_is_reminded_too_but_not_on_the_day_it_opens() throws Exception {
        Group g = group(1);
        LocalDate deadline = today(MADRID).plusDays(7);
        openPeriod(g, deadline);
        reminders.review();
        flow();
        assertThat(kinds(g.families().get(0).mother())).isEqualTo("update-period-opened");
        goTo(deadline.minusDays(1), MADRID);
        reminders.review();
        flow();
        assertThat(kinds(g.families().get(0).mother())).isEqualTo("update-period-opened,update-reminder");
        assertThat(emails.to(email(g, 0))).hasSize(2);
        assertThat(shown(emails.to(email(g, 0)).get(1))).contains(DAY.format(deadline)).doesNotContain("Mensaje inventado");
    }

    @Test
    void a_document_about_to_expire_is_told_once_unless_a_new_one_is_in_review() throws Exception {
        Group g = group(2);
        LocalDate day = today(MADRID);
        UUID type = provided(g, "medical", "expiry-date", true);
        for (int i = 0; i < 2; i++) {
            UUID member = g.families().get(i).stays();
            UUID request = change(g, i, type, "approved", day.plusDays(31));
            all("insert into groups.document_version (id, tenant_id, member_id, document_type_id, round_id, change_request_id, category,"
                    + " reviewer, validity, file_ids, expires_on, valid_from) values ('" + Ids.newId() + "', '" + g.id() + "', '" + member
                    + "', '" + type + "', '" + g.open() + "', '" + request + "', 'medical', 'section_coordinator', 'expiry-date', '{"
                    + Ids.newId() + "}', '" + day.plusDays(31) + "', '" + clock.instant().minus(Duration.ofDays(1)) + "')");
        }
        reminders.review();
        flow();
        assertThat(kinds(g.families().get(0).mother())).isEmpty();
        goTo(day.plusDays(1), MADRID);
        change(g, 1, type, "submitted", day.plusYears(1));
        for (int i = 0; i < 3; i++) {
            reminders.review();
            flow();
            goTo(day.plusDays(2 + i), MADRID);
        }
        assertThat(kinds(g.families().get(0).mother())).isEqualTo("document-expiring");
        assertThat(kinds(g.families().get(1).mother())).isEmpty();
        assertThat(emails.to(email(g, 0))).hasSize(1);
        assertThat(shown(emails.to(email(g, 0)).get(0))).contains("caduca").doesNotContain("Certificado").doesNotContain("Peque");
    }

    /** A delivery written straight to the table: its file is not the point. */
    UUID change(Group g, int family, UUID type, String status, LocalDate expiresOn) throws Exception {
        UUID id = Ids.newId();
        boolean open = "submitted".equals(status);
        String at = "'" + clock.instant().minus(Duration.ofDays(1)) + "'";
        all("insert into groups.change_request (id, tenant_id, member_id, document_type_id, round_id, status, category, reviewer,"
                + " validity, account_id, submitted_file_ids, submitted_expires_on, result_file_ids, result_expires_on, submitted_at,"
                + " resolved_at) values ('" + id + "', '" + g.id() + "', '" + g.families().get(family).stays() + "', '" + type + "', '"
                + g.open() + "', '" + status + "', 'medical', 'section_coordinator', 'expiry-date', '"
                + g.families().get(family).mother().account() + "', '{" + id + "}', '" + expiresOn + "', "
                + (open ? "null, null, " : "'{" + id + "}', '" + expiresOn + "', ") + at + ", " + (open ? "null" : at) + ")");
        return id;
    }

    // --- Changes of the member ----------------------------------------------------------------------------------------

    @Test
    void a_change_of_section_a_withdrawal_and_coming_of_age_are_told_without_names() throws Exception {
        Group g = group(3);
        openRenewal(g);
        flow();
        Family moving = g.families().get(0);
        String token = mother(g, 0);
        for (UUID m : List.of(moving.moves(), moving.stays())) {
            allSteps(token, m);
            ok(complete(token, m));
        }
        ok(submit("POST", "/v1/kraal/members/" + g.families().get(1).stays() + "/withdrawal", session(g.secretary(), g.id()),
                "{\"id\":\"" + Ids.newId() + "\",\"lastDay\":\"" + today(MADRID) + "\"}"));
        all("update groups.person set birth_date = '" + g.start().minusYears(18) + "' where id = '" + g.families().get(2).stays() + "'");
        flow();
        emails.sent.clear();
        goTo(g.start(), MADRID);
        turnover.review();
        comingOfAge.review();
        flow();
        assertThat(emails.to(email(g, 0))).hasSize(1);
        assertThat(shown(emails.to(email(g, 0)).get(0))).contains("Tropa");
        assertThat(emails.to(email(g, 1))).hasSize(1);
        assertThat(shown(emails.to(email(g, 1)).get(0))).contains("baja");
        assertThat(emails.to(email(g, 2))).hasSize(1);
        assertThat(shown(emails.to(email(g, 2)).get(0))).contains("mayor de edad");
        for (int i = 0; i < 3; i++) {
            assertThat(shown(emails.to(email(g, i)).get(0))).contains(g.name()).doesNotContain("Mayor ").doesNotContain("Peque");
        }
    }

    // --- Purge -------------------------------------------------------------------------------------------------------

    @Test
    void what_finished_long_ago_goes_and_the_notices_totals_stay() throws Exception {
        Group g = group(2);
        emails.failing.add(email(g, 1));
        UUID notice = notice(g);
        for (int i = 0; i < 10; i++) {
            send();
            later(Duration.ofHours(2));
        }
        openRenewal(g);
        // It never got to leave: it is not lost by being old.
        events();
        String path = "/v1/kraal/notices/" + notice;
        JsonNode totals = ok(get(path, session(g.cubsCoordinator(), g.id())));
        assertThat(totals.path("delivered").asInt()).isEqualTo(1);
        assertThat(totals.path("undelivered").asInt()).isEqualTo(1);
        String mine = "select kind from activities.notification where tenant_id = '" + g.id() + "' order by kind";
        later(Duration.ofDays(89));
        queue.purge();
        assertThat(all(mine)).containsExactly("notice", "notice", "renewal-opened", "renewal-opened");
        later(Duration.ofDays(2));
        queue.purge();
        assertThat(all(mine)).containsExactly("renewal-opened", "renewal-opened");
        assertThat(ok(get(path, session(g.cubsCoordinator(), g.id())))).isEqualTo(totals);
        assertThat(ok(app("GET", "/v1/family/notices/" + notice, mother(g, 0), null)).path("text").asString()).isEqualTo("Aviso inventado");
    }

    @Test
    void a_phone_nobody_uses_any_more_goes_and_one_that_changes_hands_leaves_nothing_behind() throws Exception {
        Group g = group(3);
        String first = mother(g, 0);
        String second = mother(g, 1);
        UUID shared = Ids.newId();
        String token = "auto-" + UUID.randomUUID();
        for (String who : List.of(first, second)) {
            assertThat(app("PUT", "/v1/family/devices/" + shared, who, "{\"platform\":\"ios\",\"token\":\"" + token + "\"}").statusCode())
                    .isEqualTo(204);
        }
        String count = "select account_id from activities.device where token = '%s'";
        assertThat(all(count.formatted(token))).containsExactly(g.families().get(1).mother().account().toString());

        String old = phone(mother(g, 2));
        later(Duration.ofDays(200));
        assertThat(app("PUT", "/v1/family/devices/" + shared, second, "{\"platform\":\"ios\",\"token\":\"" + token + "\"}").statusCode())
                .isEqualTo(204);
        later(Duration.ofDays(69));
        queue.purge();
        assertThat(all(count.formatted(old))).hasSize(1);
        later(Duration.ofDays(2));
        queue.purge();
        assertThat(all(count.formatted(old))).isEmpty();
        assertThat(all(count.formatted(token))).hasSize(1);
    }

    // --- Between groups -----------------------------------------------------------------------------------------------

    /** Every type of event, in one group with the other's identifiers: it queues nothing in either. */
    @Test
    void an_event_with_another_groups_identifiers_tells_nobody() throws Exception {
        Group a = group(1);
        Group b = group(1);
        openRenewal(a);
        UUID period = openPeriod(a, today(MADRID).plusDays(5));
        UUID health = sendHealth(mother(a, 0), a.families().get(0).stays());
        UUID enrollment = UUID.fromString(all("select id from groups.enrollment_application where status = 'submitted' limit 1").get(0));
        events();
        long before = Long.parseLong(all("select count(*) from activities.notification").get(0));
        UUID member = a.families().get(0).stays();
        String account = a.families().get(0).mother().account().toString();
        Map<String, Object> data = new HashMap<>();
        data.put("enrollmentId", enrollment.toString());
        data.put("changeRequestId", health.toString());
        data.put("memberId", member.toString());
        data.put("personId", member.toString());
        data.put("documentRequestId", Ids.newId().toString());
        data.put("documentTypeId", type(a).toString());
        data.put("documentVersionId", Ids.newId().toString());
        data.put("textId", Ids.newId().toString());
        data.put("version", 1);
        data.put("requiresNewSignature", true);
        data.put("status", "approved");
        data.put("updatePeriodId", period.toString());
        data.put("roundId", a.planned().toString());
        data.put("sectionId", a.cubs().toString());
        data.put("day", today(MADRID).toString());
        data.put("lastDay", today(MADRID).toString());
        data.put("accountIds", List.of(account));
        data.put("outsideSectionAge", true);
        EventConsumer c = consumers.stream().filter(x -> CONSUMER.equals(x.name())).findFirst().orElseThrow();
        assertThat(c.types()).hasSize(18);
        for (String t : c.types()) {
            CurrentContext.with(Context.system(b.id()), () -> c.module().tx().inGroupNew(() -> {
                c.process(new EventReceived(Ids.newId(), t, 1, b.id(), Instant.now(), JSON.valueToTree(data)));
                return null;
            }));
        }
        assertThat(all("select kind || dedup_key || tenant_id || created_at from activities.notification order by created_at desc")).hasSize((int) before);
        assertThat(all("select count(*) from activities.notification where tenant_id = '" + b.id() + "'")).containsExactly("0");
        flow();
        assertThat(emails.to(email(b, 0))).isEmpty();
    }
}
