package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Tuple;
import app.mikraal.activities.api.BoardTask;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.id.Ids;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/** Package 11, third part: the group's board, its attachments, confirming one has read it and its reminder. Made-up data. */
class BoardTest extends NotificationFlowTest {

    static final ZoneId CANARY = ZoneId.of("Atlantic/Canary");
    static final String FAMILY = "/v1/family/announcements";
    static final String KRAAL = "/v1/kraal/announcements";
    static final byte[] PDF = "%PDF-1.4\n%Inventado\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);

    @Autowired
    BoardTask board;
    @Autowired
    FileStore store;

    // --- Helpers ----------------------------------------------------------------------------------------------

    String coordinator(Group g) throws Exception {
        return session(g.coordinator(), g.id());
    }

    static String body(LocalDate date, String more) {
        return "\"title\":\"Titular inventado\",\"text\":\"Texto inventado\",\"allSections\":true,\"date\":\"" + date + "\"" + more;
    }

    /** {@code fields} go last: they win over the defaults only for what the defaults do not have. */
    JsonNode create(Group g, String fields) throws Exception {
        return ok(submit("POST", KRAAL, coordinator(g), "{\"id\":\"" + Ids.newId() + "\"," + fields + "}"));
    }

    static UUID id(JsonNode n) {
        return UUID.fromString(n.path("id").asString());
    }

    HttpResponse<String> publish(Group g, JsonNode a, String at) throws Exception {
        return submit("POST", KRAAL + "/" + id(a) + "/publish", coordinator(g), "{\"version\":" + a.path("version").asLong()
                + (at == null ? "" : ",\"publishAt\":\"" + at + "\"") + "}");
    }

    JsonNode published(Group g, String fields) throws Exception {
        return ok(publish(g, create(g, fields), null));
    }

    JsonNode withdraw(Group g, UUID id) throws Exception {
        return ok(submit("POST", KRAAL + "/" + id + "/withdraw", coordinator(g), null));
    }

    JsonNode board(String token) throws Exception {
        return ok(app("GET", FAMILY, token, null));
    }

    static List<String> ids(JsonNode list) {
        List<String> r = new ArrayList<>();
        list.forEach(x -> r.add(x.path("id").asString()));
        return r;
    }

    /** What the board tells, without the grouping: it looks at what is due and sends. */
    void tell() {
        board.run();
        flow();
    }

    UUID upload(Group g, byte[] content, String mime, String name) throws Exception {
        return upload(coordinator(g), content, mime, name);
    }

    UUID upload(String token, byte[] content, String mime, String name) throws Exception {
        UUID id = Ids.newId();
        JsonNode u = ok(submit("POST", "/v1/kraal/announcement-files", token, "{\"id\":\"" + id + "\",\"mimeType\":\"" + mime
                + "\",\"size\":" + content.length + ",\"name\":\"" + name + "\"}"));
        HttpRequest.Builder put = HttpRequest.newBuilder(URI.create(u.path("uploadUrl").asString()))
                .PUT(HttpRequest.BodyPublishers.ofByteArray(content));
        u.path("headers").properties().forEach(e -> put.header(e.getKey(), e.getValue().asString()));
        assertThat(http.send(put.build(), HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(200);
        return id;
    }

    boolean exists(Group g, String key) {
        return CurrentContext.with(Context.system(g.id()), () -> store.exists(key));
    }

    HttpResponse<byte[]> open(String link) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create(link)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
    }

    /** Both children of that family are now in the troop. */
    void toTroop(Group g, int family) throws Exception {
        for (UUID m : List.of(g.families().get(family).moves(), g.families().get(family).stays())) {
            sql(g.id(), "update groups.membership set section_id = '" + g.troop() + "' where person_id = '" + m + "'");
        }
    }

    // --- Reading it -------------------------------------------------------------------------------------------

    @Test
    void a_published_announcement_is_on_the_board_of_its_sections_families_and_told_once() throws Exception {
        Group g = group(2);
        toTroop(g, 1);
        String cubs = mother(g, 0);
        String troop = mother(g, 1);
        String phone = phone(cubs);
        String only = "\"title\":\"Solo manada\",\"text\":\"Texto inventado\",\"allSections\":false,\"sectionIds\":[\"" + g.cubs()
                + "\"],\"date\":\"" + today(MADRID).plusDays(3) + "\",\"startTime\":\"17:30\",\"endTime\":\"19:00\",\"place\":\"Local inventado\"";
        JsonNode draft = create(g, only);
        assertThat(board(cubs).path("pinned")).isEmpty();
        JsonNode before = ok(get(KRAAL + "/" + id(draft), coordinator(g)));
        assertThat(before.path("audience").path("families").asInt()).isEqualTo(1);
        assertThat(before.path("audience").path("recipients").asInt()).isEqualTo(1);

        JsonNode a = ok(publish(g, draft, null));
        assertThat(a.path("status").asString()).isEqualTo("published");
        JsonNode b = board(cubs);
        assertThat(ids(b.path("pinned"))).containsExactly(id(a).toString());
        assertThat(b.path("unread").asInt()).isEqualTo(1);
        JsonNode shown = b.path("pinned").get(0);
        assertThat(shown.path("sections").get(0).path("name").asString()).isEqualTo("Manada");
        assertThat(shown.path("members")).hasSize(2);
        assertThat(shown.has("author")).isFalse();
        assertThat(shown.path("calendar").path("allDay").asBoolean()).isFalse();
        assertThat(Instant.parse(shown.path("calendar").path("startsAt").asString()))
                .isEqualTo(today(MADRID).plusDays(3).atTime(17, 30).atZone(MADRID).toInstant());
        assertThat(shown.path("calendar").path("place").asString()).isEqualTo("Local inventado");
        assertThat(board(troop).path("pinned")).isEmpty();
        problem(app("GET", FAMILY + "/" + id(a), troop, null), 404, "not-found");

        flow();
        assertThat(pushes.to(phone)).hasSize(1);
        assertThat(emails.to(email(g, 0))).hasSize(1);
        assertThat(emails.to(email(g, 1))).isEmpty();
        // S148: nothing a person wrote.
        assertThat(pushes.to(phone).toString() + emails.to(email(g, 0))).contains(g.name()).contains("tablón")
                .doesNotContain("Solo manada").doesNotContain("inventado").doesNotContain("Local ");

        assertThat(ok(app("POST", FAMILY + "/" + id(a) + "/read", cubs, null)).path("read").asBoolean()).isTrue();
        ok(app("POST", FAMILY + "/" + id(a) + "/read", cubs, null));
        assertThat(board(cubs).path("unread").asInt()).isZero();
        JsonNode follow = ok(get(KRAAL + "/" + id(a), coordinator(g))).path("followUp");
        assertThat(follow.path("read").asInt()).isEqualTo(1);
        assertThat(follow.path("delivered").asInt()).isEqualTo(1);
        // Publishing again changes nothing, whatever the version.
        assertThat(ok(publish(g, draft, null))).isEqualTo(a);
        flow();
        assertThat(pushes.to(phone)).hasSize(1);
        assertThat(all("select count(*) from activities.outbox where type = 'activities.announcement-published.v1' and tenant_id = '"
                + g.id() + "'")).containsExactly("1");
    }

    @Test
    void who_changes_section_sees_the_new_ones_and_who_loses_the_right_sees_none() throws Exception {
        Group g = group(1);
        String mother = mother(g, 0);
        String at = "\"title\":\"T\",\"text\":\"T\",\"allSections\":false,\"date\":\"" + today(MADRID).plusDays(3) + "\",\"sectionIds\":[\"%s\"]";
        UUID cubs = id(published(g, at.formatted(g.cubs())));
        UUID troop = id(published(g, at.formatted(g.troop())));
        assertThat(ids(board(mother).path("pinned"))).containsExactly(cubs.toString());
        toTroop(g, 0);
        assertThat(ids(board(mother).path("pinned"))).containsExactly(troop.toString());
        // What was waiting about the section they are no longer in does not leave.
        flow();
        assertThat(outcomes(g.families().get(0).mother(), "announcement")).containsExactly("no-longer-receives");
        for (UUID m : List.of(g.families().get(0).moves(), g.families().get(0).stays())) {
            ok(submit("PUT", "/v1/kraal/members/" + m + "/guardians/" + g.families().get(0).mother().person() + "/rights", coordinator(g),
                    "{\"rights\":[\"view\"],\"reason\":\"Prueba inventada\"}"));
        }
        assertThat(board(mother).path("pinned")).isEmpty();
        problem(app("GET", FAMILY + "/" + troop, mother, null), 404, "not-found");
        problem(app("GET", FAMILY + "?memberId=" + g.families().get(0).stays(), mother, null), 404, "not-found");
        assertThat(ok(app("GET", "/v1/family/home", mother, null)).path("board").path("pinnedTotal").asInt()).isZero();
    }

    @Test
    void with_a_child_in_each_section_the_board_is_filtered_by_child() throws Exception {
        Group g = group(1);
        UUID moves = g.families().get(0).moves();
        sql(g.id(), "update groups.membership set section_id = '" + g.troop() + "' where person_id = '" + moves + "'");
        String mother = mother(g, 0);
        String at = "\"title\":\"T\",\"text\":\"T\",\"allSections\":false,\"date\":\"" + today(MADRID) + "\",\"sectionIds\":[\"%s\"]";
        UUID cubs = id(published(g, at.formatted(g.cubs())));
        UUID troop = id(published(g, at.formatted(g.troop())));
        assertThat(ids(board(mother).path("pinned"))).containsExactlyInAnyOrder(cubs.toString(), troop.toString());
        JsonNode one = ok(app("GET", FAMILY + "?memberId=" + moves, mother, null));
        assertThat(ids(one.path("pinned"))).containsExactly(troop.toString());
        assertThat(one.path("unread").asInt()).isEqualTo(1);
    }

    // --- Pinned and scheduled, by the group's clock -----------------------------------------------------------

    @Test
    void it_is_pinned_until_its_date_ends_in_the_group_also_in_the_canary_islands() throws Exception {
        for (ZoneId zone : List.of(MADRID, CANARY)) {
            LocalDate day = today(MADRID).plusDays(2);
            goTo(day.minusDays(1), zone);
            Group g = group(1, day.plusDays(20), zone);
            String id = id(published(g, body(day, ""))).toString();
            // Half past twelve at night in Madrid is still the day before in the Canary Islands.
            goTo(day, zone, 23, 30);
            assertThat(ids(board(mother(g, 0)).path("pinned"))).as(zone.getId()).containsExactly(id);
            goTo(day.plusDays(1), zone, 0, 1);
            JsonNode b = board(mother(g, 0));
            assertThat(b.path("pinned")).as(zone.getId()).isEmpty();
            assertThat(ids(b.path("earlier"))).containsExactly(id);
            assertThat(b.path("unread").asInt()).isZero();
            assertThat(b.path("earlier").get(0).path("pinned").asBoolean()).isFalse();
        }
    }

    @Test
    void a_scheduled_one_appears_at_its_hour_in_the_group_and_once_with_two_instances() throws Exception {
        LocalDate day = today(MADRID).plusDays(1);
        for (ZoneId zone : List.of(MADRID, CANARY)) {
            goTo(day.minusDays(1), zone);
            Group g = group(1, day.plusDays(20), zone);
            JsonNode a = create(g, body(day.plusDays(1), ""));
            problem(publish(g, a, day.minusDays(1) + "T11:59"), 400, "invalid-request");
            problem(publish(g, a, day.plusDays(2) + "T10:00"), 400, "invalid-request");
            JsonNode scheduled = ok(publish(g, a, day + "T10:00"));
            assertThat(scheduled.path("status").asString()).isEqualTo("scheduled");
            assertThat(scheduled.path("publishAt").asString()).isEqualTo(day + "T10:00");
            assertThat(ok(publish(g, a, day + "T10:00"))).isEqualTo(scheduled);
            goTo(day, zone, 9, 59);
            board.run();
            assertThat(board(mother(g, 0)).path("pinned")).as(zone.getId()).isEmpty();
            goTo(day, zone, 10, 0);
            CompletableFuture<Void> other = CompletableFuture.runAsync(board::run);
            board.run();
            other.get();
            assertThat(board(mother(g, 0)).path("pinned")).as(zone.getId()).hasSize(1);
            flow();
            assertThat(emails.to(email(g, 0))).hasSize(1);
        }
    }

    @Test
    void the_day_the_clock_changes_it_appears_at_the_hour_that_was_written() throws Exception {
        // 28 March 2027: at 2:00 it is 3:00 in Madrid (1:00 is 2:00 in the Canary Islands). 31 October: the hour repeats.
        record Case(ZoneId zone, String day, String at, String expected) {
        }
        for (Case c : List.of(new Case(MADRID, "2027-03-28", "10:00", "2027-03-28T08:00:00Z"),
                new Case(CANARY, "2027-03-28", "10:00", "2027-03-28T09:00:00Z"),
                new Case(MADRID, "2027-03-28", "02:30", "2027-03-28T01:30:00Z"),
                new Case(CANARY, "2027-03-28", "01:30", "2027-03-28T01:30:00Z"),
                new Case(MADRID, "2027-10-31", "02:30", "2027-10-31T00:30:00Z"),
                new Case(CANARY, "2027-10-31", "10:00", "2027-10-31T10:00:00Z"))) {
            LocalDate day = LocalDate.parse(c.day());
            goTo(day.minusDays(1), c.zone());
            Group g = group(1, day.plusDays(20), c.zone());
            JsonNode a = ok(publish(g, create(g, body(day, "")), c.day() + "T" + c.at()));
            assertThat(Instant.parse(all("select to_char(publish_at at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') from activities.announcement"
                    + " where id = '" + id(a) + "'").get(0))).as(c.toString()).isEqualTo(Instant.parse(c.expected()));
        }
    }

    @Test
    void an_automatic_one_published_at_night_waits_until_the_morning_to_be_told() throws Exception {
        LocalDate day = today(MADRID).plusDays(1);
        goTo(day, CANARY, 23, 0);
        Group g = group(1, day.plusDays(20), CANARY);
        published(g, body(day.plusDays(3), ""));
        flow();
        assertThat(board(mother(g, 0)).path("pinned")).hasSize(1);
        assertThat(emails.to(email(g, 0))).isEmpty();
        goTo(day.plusDays(1), CANARY, 7, 59);
        send();
        assertThat(emails.to(email(g, 0))).isEmpty();
        goTo(day.plusDays(1), CANARY, 8, 1);
        send();
        assertThat(emails.to(email(g, 0))).hasSize(1);
    }

    // --- The reminder and withdrawing it ----------------------------------------------------------------------

    @Test
    void the_reminder_leaves_once_at_nine_on_its_day_by_the_groups_clock() throws Exception {
        for (ZoneId zone : List.of(MADRID, CANARY)) {
            LocalDate day = today(MADRID).plusDays(5);
            goTo(day.minusDays(4), zone);
            Group g = group(1, day.plusDays(20), zone);
            JsonNode a = published(g, body(day, ",\"reminderOn\":\"" + day.minusDays(2) + "\""));
            tell();
            assertThat(emails.to(email(g, 0))).hasSize(1);
            goTo(day.minusDays(2), zone, 8, 59);
            tellNow();
            assertThat(emails.to(email(g, 0))).as(zone.getId()).hasSize(1);
            goTo(day.minusDays(2), zone, 9, 0);
            CompletableFuture<Void> other = CompletableFuture.runAsync(board::run);
            tell();
            other.get();
            tell();
            assertThat(emails.to(email(g, 0))).as(zone.getId()).hasSize(2);
            assertThat(emails.to(email(g, 0)).get(1).toString()).contains("Se acerca").doesNotContain("inventado");
            JsonNode after = ok(get(KRAAL + "/" + id(a), coordinator(g))).path("announcement");
            assertThat(after.path("reminderSentAt").asString()).isNotBlank();
            // Sent already: moving it would promise another one.
            JsonNode refused = problem(submit("PUT", KRAAL + "/" + id(a), coordinator(g), "{\"version\":" + after.path("version").asLong() + ","
                    + body(day, ",\"reminderOn\":\"" + day + "\"") + "}"), 409, "announcement-field-fixed");
            assertThat(refused.path("fields").toString()).isEqualTo("[\"reminderOn\"]");
            goTo(today(MADRID), MADRID);
        }
    }

    /** Without letting the grouping time go by. */
    void tellNow() {
        board.run();
        events();
        send();
    }

    @Test
    void withdrawing_it_takes_it_off_the_board_and_stops_what_was_waiting_and_the_reminder() throws Exception {
        Group g = group(1);
        String mother = mother(g, 0);
        LocalDate day = today(MADRID).plusDays(5);
        UUID file = upload(g, PDF, "application/pdf", "Plan inventado.pdf");
        JsonNode a = published(g, body(day, ",\"reminderOn\":\"" + day.minusDays(1) + "\",\"fileIds\":[\"" + file + "\"]"));
        String link = ok(app("GET", FAMILY + "/" + id(a) + "/attachments/" + file + "/link", mother, null)).path("url").asString();
        assertThat(open(link).statusCode()).isEqualTo(200);
        assertThat(ok(app("GET", "/v1/family/home", mother, null)).path("board").path("pinnedTotal").asInt()).isEqualTo(1);
        JsonNode w = withdraw(g, id(a));
        assertThat(w.path("status").asString()).isEqualTo("withdrawn");
        assertThat(withdraw(g, id(a))).isEqualTo(w);
        assertThat(board(mother).path("pinned")).isEmpty();
        assertThat(ok(app("GET", "/v1/family/home", mother, null)).path("board").path("pinnedTotal").asInt()).isZero();
        problem(app("GET", FAMILY + "/" + id(a), mother, null), 404, "not-found");
        problem(app("POST", FAMILY + "/" + id(a) + "/read", mother, null), 404, "not-found");
        problem(app("GET", FAMILY + "/" + id(a) + "/attachments/" + file + "/link", mother, null), 404, "not-found");
        assertThat(open(link).statusCode()).isEqualTo(403);
        flow();
        assertThat(outcomes(g.families().get(0).mother(), "announcement")).containsExactly("no-longer-needed");
        goTo(day.minusDays(1), MADRID);
        tell();
        assertThat(emails.to(email(g, 0))).isEmpty();
        assertThat(kinds(g.families().get(0).mother())).isEqualTo("announcement");
        problem(publish(g, w, null), 409, "announcement-withdrawn");
        problem(submit("PUT", KRAAL + "/" + id(a), coordinator(g), "{\"version\":" + w.path("version").asLong() + "," + body(day, "") + "}"),
                409, "announcement-withdrawn");
    }

    @Test
    void a_reminder_already_waiting_is_not_sent_once_withdrawn_nor_a_scheduled_one_published() throws Exception {
        Group g = group(1);
        LocalDate day = today(MADRID).plusDays(3);
        JsonNode a = published(g, body(day, ",\"reminderOn\":\"" + day.minusDays(1) + "\""));
        JsonNode s = ok(publish(g, create(g, body(day, "")), day.minusDays(1) + "T10:00"));
        flow();
        goTo(day.minusDays(1), MADRID, 9, 30);
        board.run();
        assertThat(kinds(g.families().get(0).mother())).isEqualTo("announcement,announcement-reminder");
        withdraw(g, id(a));
        withdraw(g, id(s));
        goTo(day.minusDays(1), MADRID, 10, 30);
        tell();
        assertThat(emails.to(email(g, 0))).hasSize(1);
        assertThat(outcomes(g.families().get(0).mother(), "announcement-reminder")).containsExactly("no-longer-needed");
        assertThat(board(mother(g, 0)).path("pinned")).isEmpty();
    }

    // --- Confirming -------------------------------------------------------------------------------------------

    @Test
    void confirming_is_of_what_was_read_and_the_kraal_sees_who() throws Exception {
        Group g = group(2);
        String mother = mother(g, 0);
        LocalDate day = today(MADRID).plusDays(4);
        JsonNode a = published(g, body(day, ",\"requestConfirmation\":true"));
        String confirm = FAMILY + "/" + id(a) + "/confirm";
        JsonNode home = ok(app("GET", "/v1/family/home", mother, null));
        assertThat(pending(home)).hasSize(1);
        assertThat(pending(home).get(0).path("members")).hasSize(2);
        assertThat(pending(home).get(0).path("target").path("screen").asString()).isEqualTo("announcement");

        JsonNode shown = ok(app("GET", FAMILY + "/" + id(a), mother, null));
        assertThat(shown.path("confirmationRequested").asBoolean()).isTrue();
        JsonNode edited = ok(submit("PUT", KRAAL + "/" + id(a), coordinator(g), "{\"version\":" + a.path("version").asLong() + ","
                + body(day.plusDays(1), ",\"requestConfirmation\":true") + "}"));
        long now = problem(app("POST", confirm, mother, "{\"version\":" + shown.path("version").asInt() + "}"), 409, "announcement-changed")
                .path("version").asLong();
        assertThat(now).isEqualTo(shown.path("version").asInt() + 1);
        JsonNode done = ok(app("POST", confirm, mother, "{\"version\":" + now + "}"));
        assertThat(done.path("confirmedAt").asString()).isNotBlank();
        assertThat(done.path("read").asBoolean()).isTrue();
        assertThat(ok(app("POST", confirm, mother, "{\"version\":" + now + "}"))).isEqualTo(done);
        assertThat(pending(ok(app("GET", "/v1/family/home", mother, null)))).isEmpty();
        assertThat(pending(ok(app("GET", "/v1/family/home", mother(g, 1), null)))).hasSize(1);
        assertThat(all("select count(*) from activities.outbox where type = 'activities.reading-confirmed.v1' and tenant_id = '" + g.id()
                + "'")).containsExactly("1");

        JsonNode detail = ok(get(KRAAL + "/" + id(a), coordinator(g)));
        assertThat(detail.path("confirmations")).hasSize(1);
        assertThat(detail.path("confirmations").get(0).path("person").path("name").asString()).isEqualTo("Madre 0");
        assertThat(detail.path("confirmations").get(0).path("changedSince").asBoolean()).isFalse();
        ok(submit("PUT", KRAAL + "/" + id(a), coordinator(g), "{\"version\":" + edited.path("version").asLong() + ","
                + body(day.plusDays(2), ",\"requestConfirmation\":true") + "}"));
        assertThat(ok(get(KRAAL + "/" + id(a), coordinator(g))).path("confirmations").get(0).path("changedSince").asBoolean()).isTrue();
        assertThat(ok(app("GET", FAMILY + "/" + id(a), mother, null)).path("changedSinceConfirmed").asBoolean()).isTrue();

        JsonNode plain = published(g, body(day, ""));
        problem(app("POST", FAMILY + "/" + id(plain) + "/confirm", mother, "{\"version\":1}"), 409, "confirmation-not-requested");
        problem(app("POST", confirm, mother, "{}"), 400, "invalid-request");
    }

    static List<JsonNode> pending(JsonNode home) {
        List<JsonNode> r = new ArrayList<>();
        home.path("pending").path("items").forEach(p -> {
            if (p.path("kind").asString().equals("reading-confirmation")) {
                r.add(p);
            }
        });
        return r;
    }

    // --- Writing it -------------------------------------------------------------------------------------------

    @Test
    void creating_is_repeatable_and_editing_needs_the_version_and_keeps_what_is_fixed() throws Exception {
        Group g = group(1);
        String c = coordinator(g);
        UUID id = Ids.newId();
        LocalDate day = today(MADRID).plusDays(4);
        String create = "{\"id\":\"" + id + "\"," + body(day, "") + "}";
        JsonNode a = ok(submit("POST", KRAAL, c, create));
        assertThat(ok(submit("POST", KRAAL, c, create))).isEqualTo(a);
        problem(submit("POST", KRAAL, c, create.replace("Titular", "Otro")), 409, "conflict");
        // Drafts can change everything.
        JsonNode b = ok(submit("PUT", KRAAL + "/" + id, c, "{\"version\":1,\"title\":\"Otro\",\"text\":\"T\",\"allSections\":false,"
                + "\"sectionIds\":[\"" + g.cubs() + "\"],\"requestConfirmation\":true,\"date\":\"" + day + "\"}"));
        assertThat(b.path("version").asLong()).isEqualTo(2);
        problem(submit("PUT", KRAAL + "/" + id, c, "{\"version\":1," + body(day, "") + "}"), 409, "announcement-changed");
        problem(submit("POST", KRAAL + "/" + id + "/publish", c, "{\"version\":1}"), 409, "announcement-changed");
        JsonNode p = ok(submit("POST", KRAAL + "/" + id + "/publish", c, "{\"version\":2}"));
        JsonNode fixed = problem(submit("PUT", KRAAL + "/" + id, c, "{\"version\":" + p.path("version").asLong() + "," + body(day, "") + "}"), 409,
                "announcement-field-fixed");
        assertThat(fixed.path("fields").toString()).contains("sectionIds").contains("requestConfirmation");
        // Editing it tells nobody again.
        ok(submit("PUT", KRAAL + "/" + id, c, "{\"version\":" + p.path("version").asLong() + ",\"title\":\"Corregido\",\"text\":\"T\","
                + "\"allSections\":false,\"sectionIds\":[\"" + g.cubs() + "\"],\"requestConfirmation\":true,\"date\":\"" + day + "\"}"));
        flow();
        assertThat(emails.to(email(g, 0))).hasSize(1);
        assertThat(ids(ok(get(KRAAL + "?status=published", c)).path("announcements"))).containsExactly(id.toString());
        assertThat(ok(get(KRAAL + "?status=draft", c)).path("announcements")).isEmpty();
        problem(get(KRAAL + "?status=other", c), 400, "invalid-request");
    }

    @Test
    void wrong_data_is_refused_field_by_field() throws Exception {
        Group g = group(1);
        String c = coordinator(g);
        LocalDate day = today(MADRID).plusDays(4);
        String good = "\"title\":\"T\",\"text\":\"T\",\"allSections\":true,\"date\":\"" + day + "\"";
        for (String[] x : new String[][] {
                {"title", good.replace("\"title\":\"T\"", "\"title\":\" \"")}, {"title", good.replace("\"title\":\"T\"", "\"title\":\"" + "a".repeat(121) + "\"")},
                {"text", good.replace("\"text\":\"T\"", "\"text\":\"" + "a".repeat(4001) + "\"")},
                {"sectionIds", good + ",\"sectionIds\":[\"" + g.cubs() + "\"]"}, {"sectionIds", good.replace("true", "false")},
                {"sectionIds", good.replace("true", "false") + ",\"sectionIds\":[\"" + app.mikraal.app.testing.SeedData.section("brezo", "troop") + "\"]"},
                {"date", good.replace(day.toString(), today(MADRID).minusDays(1).toString())},
                {"endTime", good + ",\"endTime\":\"10:00\""}, {"endTime", good + ",\"startTime\":\"10:00\",\"endTime\":\"10:00\""},
                {"startTime", good + ",\"startTime\":\"25:00\""}, {"place", good + ",\"place\":\"" + "a".repeat(201) + "\""},
                {"reminderOn", good + ",\"reminderOn\":\"" + day.plusDays(1) + "\""}, {"reminderOn", good + ",\"reminderOn\":\"" + today(MADRID) + "\""},
                {"allSections", good.replace("\"allSections\":true,", "")}}) {
            JsonNode p = problem(submit("POST", KRAAL, c, "{\"id\":\"" + Ids.newId() + "\"," + x[1] + "}"), 400, "invalid-request");
            assertThat(p.path("fields").toString()).as(x[1]).isEqualTo("[\"" + x[0] + "\"]");
        }
    }

    @Test
    void the_board_goes_in_pages_from_newest_to_oldest_with_nothing_repeated() throws Exception {
        Group g = group(1);
        LocalDate day = today(MADRID);
        List<String> all = new ArrayList<>();
        for (int i = 0; i < 53; i++) {
            UUID id = Ids.newId();
            all.add(id.toString());
            all("insert into activities.announcement (id, tenant_id, status, title, text, all_sections, section_ids, date, request_confirmation, author_account_id,"
                    + " created_at, updated_at, published_at, families, recipients, members_not_reached) values ('" + id + "', '" + g.id()
                    + "', 'published', 'T', 'T', true, '{}', '" + day.minusDays(1 + i / 3) + "', false, '" + g.coordinator().account()
                    + "', now(), now(), now(), 0, 0, 0)");
        }
        String mother = mother(g, 0);
        JsonNode first = board(mother);
        assertThat(first.path("hasMore").asBoolean()).isTrue();
        List<String> seen = ids(first.path("earlier"));
        assertThat(seen).hasSize(50);
        JsonNode second = ok(app("GET", FAMILY + "?before=" + seen.get(49), mother, null));
        assertThat(second.path("hasMore").asBoolean()).isFalse();
        seen.addAll(ids(second.path("earlier")));
        assertThat(seen).containsExactlyInAnyOrderElementsOf(all).doesNotHaveDuplicates();
        JsonNode kraal = ok(get(KRAAL, coordinator(g)));
        assertThat(kraal.path("hasMore").asBoolean()).isTrue();
        List<String> managed = ids(kraal.path("announcements"));
        managed.addAll(ids(ok(get(KRAAL + "?before=" + managed.get(49), coordinator(g))).path("announcements")));
        assertThat(managed).containsExactlyInAnyOrderElementsOf(all);
    }

    @Test
    void the_totals_stay_when_the_notifications_go() throws Exception {
        Group g = group(2);
        emails.failing.add(email(g, 1));
        JsonNode a = published(g, body(today(MADRID).plusDays(100), ""));
        for (int i = 0; i < 10; i++) {
            flow();
            later(Duration.ofHours(24));
        }
        JsonNode totals = ok(get(KRAAL + "/" + id(a), coordinator(g))).path("followUp");
        assertThat(totals.path("delivered").asInt()).isEqualTo(1);
        assertThat(totals.path("undelivered").asInt()).isEqualTo(1);
        later(Duration.ofDays(91));
        queue.purge();
        assertThat(kinds(g.families().get(0).mother())).isEmpty();
        assertThat(ok(get(KRAAL + "/" + id(a), coordinator(g))).path("followUp")).isEqualTo(totals);
    }

    // --- Attachments ------------------------------------------------------------------------------------------

    @Test
    void an_attachment_is_checked_like_a_document_kept_encrypted_and_opened_only_by_who_sees_the_announcement() throws Exception {
        Group g = group(2);
        toTroop(g, 1);
        UUID file = upload(g, PDF, "application/pdf", "../Plan inventado.pdf");
        JsonNode a = create(g, "\"title\":\"T\",\"text\":\"T\",\"allSections\":false,\"sectionIds\":[\"" + g.cubs() + "\"],\"date\":\""
                + today(MADRID).plusDays(3) + "\",\"fileIds\":[\"" + file + "\"]");
        assertThat(a.path("attachments").get(0).path("name").asString()).doesNotContain("/").endsWith("Plan inventado.pdf");
        assertThat(exists(g, "announcement-uploads/" + file)).isFalse();
        assertThat(new String(CurrentContext.with(Context.system(g.id()), () -> store.read("announcements/" + file)), StandardCharsets.ISO_8859_1)).doesNotContain("Inventado");
        String mother = mother(g, 0);
        String path = "/" + id(a) + "/attachments/" + file + "/link";
        // A draft is only the kraal's.
        problem(app("GET", FAMILY + path, mother, null), 404, "not-found");
        String kraalLink = ok(get(KRAAL + path, coordinator(g))).path("url").asString();
        assertThat(open(kraalLink).body()).isEqualTo(PDF);
        ok(publish(g, a, null));
        String link = ok(app("GET", FAMILY + path, mother, null)).path("url").asString();
        HttpResponse<byte[]> r = open(link);
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(r.body()).isEqualTo(PDF);
        assertThat(r.headers().firstValue("Cache-Control").orElse("")).contains("no-store");
        problem(app("GET", FAMILY + path, mother(g, 1), null), 404, "not-found");
        flow();
        assertThat(emails.to(email(g, 0)).toString()).doesNotContain("Plan");
        // The link stops working with the right, and with time.
        toTroop(g, 0);
        assertThat(open(link).statusCode()).isEqualTo(403);
        later(Duration.ofMinutes(6));
        assertThat(open(kraalLink).statusCode()).isEqualTo(403);
        // The same file is not used in two announcements.
        problem(submit("POST", KRAAL, coordinator(g), "{\"id\":\"" + Ids.newId() + "\","
                + body(today(MADRID).plusDays(3), ",\"fileIds\":[\"" + file + "\"]") + "}"), 409, "file-not-available");
    }

    @Test
    void what_is_not_what_it_says_too_big_or_never_uploaded_is_refused_and_what_is_left_over_goes() throws Exception {
        Group g = group(1);
        String c = coordinator(g);
        byte[] executable = new byte[] {'M', 'Z', 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13};
        UUID bad = upload(g, executable, "application/pdf", "plan.pdf");
        String with = "{\"id\":\"%s\"," + body(today(MADRID).plusDays(3), ",\"fileIds\":[\"%s\"]") + "}";
        problem(submit("POST", KRAAL, c, with.formatted(Ids.newId(), bad)), 415, "file-type-not-allowed");
        assertThat(exists(g, "announcement-uploads/" + bad)).isFalse();
        problem(submit("POST", KRAAL, c, with.formatted(Ids.newId(), bad)), 409, "file-not-available");
        String start = "{\"id\":\"" + Ids.newId() + "\",\"mimeType\":\"%s\",\"size\":%d,\"name\":\"a\"}";
        problem(submit("POST", "/v1/kraal/announcement-files", c, start.formatted("application/x-msdownload", 10)), 415, "file-type-not-allowed");
        problem(submit("POST", "/v1/kraal/announcement-files", c, start.formatted("application/pdf", 10485761)), 413, "file-too-large");
        UUID missing = Ids.newId();
        ok(submit("POST", "/v1/kraal/announcement-files", c, start.formatted("application/pdf", 10).replaceFirst("\"id\":\"[^\"]+", "\"id\":\"" + missing)));
        problem(submit("POST", KRAAL, c, with.formatted(Ids.newId(), missing)), 409, "file-not-uploaded");

        // Taken out in an edit, it stops being seen and is deleted; the one that stays, stays.
        UUID stays = upload(g, PDF, "application/pdf", "a.pdf");
        UUID goes = upload(g, PDF, "application/pdf", "b.pdf");
        JsonNode a = published(g, body(today(MADRID).plusDays(3), ",\"fileIds\":[\"" + stays + "\",\"" + goes + "\"]"));
        ok(submit("PUT", KRAAL + "/" + id(a), c, "{\"version\":" + a.path("version").asLong() + ","
                + body(today(MADRID).plusDays(3), ",\"fileIds\":[\"" + stays + "\"]") + "}"));
        problem(app("GET", FAMILY + "/" + id(a) + "/attachments/" + goes + "/link", mother(g, 0), null), 404, "not-found");
        board.purgeUploads();
        assertThat(exists(g, "announcements/" + goes)).isTrue();
        later(Duration.ofHours(25));
        board.purgeUploads();
        assertThat(exists(g, "announcements/" + goes)).isFalse();
        assertThat(exists(g, "announcements/" + stays)).isTrue();
    }

    // --- Permissions, no session and other groups -------------------------------------------------------------

    @Test
    void only_the_secretary_and_the_coordinations_write_on_the_board_and_every_operation_needs_a_session() throws Exception {
        Group g = group(2);
        // A scouter of the section who does not coordinate it.
        var scouter = g.families().get(1).mother();
        CurrentContext.with(Context.system(g.id()), () -> {
            permissions.grant(List.of(new Tuple(FgaObject.account(scouter.account()), Relations.SCOUTER, FgaObject.section(g.cubs()))));
            return null;
        });
        JsonNode a = published(g, body(today(MADRID).plusDays(3), ""));
        String create = "{\"id\":\"" + Ids.newId() + "\"," + body(today(MADRID).plusDays(3), "") + "}";
        String file = "{\"id\":\"" + Ids.newId() + "\",\"mimeType\":\"application/pdf\",\"size\":10,\"name\":\"a.pdf\"}";
        String one = KRAAL + "/" + id(a);
        String[][] kraal = {{"GET", KRAAL, null}, {"POST", KRAAL, create}, {"GET", one, null}, {"PUT", one, create.replaceFirst("\"id\":\"[^\"]+\"", "\"version\":2")},
                {"POST", one + "/publish", "{\"version\":2}"}, {"POST", one + "/withdraw", null},
                {"GET", one + "/attachments/" + Ids.newId() + "/link", null}, {"POST", "/v1/kraal/announcement-files", file}};
        for (String[] r : kraal) {
            assertThat(submit(r[0], r[1], null, r[2]).statusCode()).as(r[0] + r[1]).isEqualTo(401);
            for (var who : List.of(scouter, g.families().get(0).mother())) {
                problem(submit(r[0], r[1], session(who, g.id()), r[2]), 403, "forbidden");
            }
        }
        String oneFactor = Tokens.of(g.coordinator().subject(), sid());
        ok(submit("PUT", "/v1/session/context", oneFactor, "{\"groupId\":\"" + g.id() + "\"}"));
        assertThat(submit("GET", KRAAL, oneFactor, null).statusCode()).isEqualTo(403);
        String mine = FAMILY + "/" + id(a);
        for (String[] r : new String[][] {{"GET", FAMILY}, {"GET", mine}, {"POST", mine + "/read"}, {"POST", mine + "/confirm"},
                {"GET", mine + "/attachments/" + Ids.newId() + "/link"}}) {
            assertThat(app(r[0], r[1], null, r[1].endsWith("confirm") ? "{\"version\":1}" : null).statusCode()).as(r[1]).isEqualTo(401);
        }
        // The coordination has no child here: its family board is empty.
        assertThat(board(coordinator(g)).path("pinned")).isEmpty();
        problem(app("GET", mine, coordinator(g), null), 404, "not-found");
    }

    @Test
    void the_secretary_writes_for_the_whole_group_like_the_coordination() throws Exception {
        Group g = group(1);
        String secretary = session(g.secretary(), g.id());
        LocalDate day = today(MADRID).plusDays(3);
        JsonNode theirs = published(g, body(day, ""));
        JsonNode list = ok(get(KRAAL, secretary));
        assertThat(ids(list.path("announcements"))).containsExactly(id(theirs).toString());
        assertThat(list.path("writesFor").path("allSections").asBoolean()).isTrue();
        assertThat(ids(list.path("writesFor").path("sections"))).contains(g.cubs().toString(), g.troop().toString());
        JsonNode mine = ok(submit("POST", KRAAL, secretary, "{\"id\":\"" + Ids.newId() + "\"," + body(day, "") + "}"));
        ok(submit("POST", KRAAL + "/" + id(mine) + "/publish", secretary, "{\"version\":1}"));
        assertThat(ids(board(mother(g, 0)).path("pinned"))).contains(id(mine).toString());
        ok(submit("POST", KRAAL + "/" + id(theirs) + "/withdraw", secretary, null));
        // The mailbox stays with the group coordination.
        problem(get("/v1/kraal/email-account", secretary), 403, "forbidden");
    }

    @Test
    void whoever_coordinates_a_section_writes_only_for_it_and_sees_nothing_that_is_for_others() throws Exception {
        Group g = group(2);
        toTroop(g, 1);
        String cubs = session(g.cubsCoordinator(), g.id());
        LocalDate day = today(MADRID).plusDays(3);
        String to = "\"title\":\"T\",\"text\":\"T\",\"allSections\":false,\"date\":\"" + day + "\",\"sectionIds\":[%s]";
        String onlyCubs = to.formatted("\"" + g.cubs() + "\"");
        String onlyTroop = to.formatted("\"" + g.troop() + "\"");
        String both = to.formatted("\"" + g.cubs() + "\",\"" + g.troop() + "\"");

        JsonNode mine = ok(submit("POST", KRAAL, cubs, "{\"id\":\"" + Ids.newId() + "\"," + onlyCubs + "}"));
        String one = KRAAL + "/" + id(mine);
        UUID file = upload(cubs, PDF, "application/pdf", "a.pdf");
        JsonNode edited = ok(submit("PUT", one, cubs, "{\"version\":1," + onlyCubs + ",\"fileIds\":[\"" + file + "\"]}"));
        // Neither for others from the start nor by editing it.
        for (String other : List.of(onlyTroop, both, body(day, ""))) {
            problem(submit("POST", KRAAL, cubs, "{\"id\":\"" + Ids.newId() + "\"," + other + "}"), 403, "forbidden");
            problem(submit("PUT", one, cubs, "{\"version\":" + edited.path("version").asLong() + "," + other + "}"), 403, "forbidden");
        }
        ok(submit("POST", one + "/publish", cubs, "{\"version\":" + edited.path("version").asLong() + "}"));
        assertThat(ids(board(mother(g, 0)).path("pinned"))).containsExactly(id(mine).toString());
        assertThat(board(mother(g, 1)).path("pinned")).isEmpty();
        assertThat(ok(get(one, cubs)).path("audience").path("families").asInt()).isEqualTo(1);
        assertThat(open(ok(get(one + "/attachments/" + file + "/link", cubs)).path("url").asString()).statusCode()).isEqualTo(200);

        // What the coordination wrote for this section alone is also theirs; what is for others too, is not.
        UUID shared = id(published(g, onlyCubs));
        for (String other : List.of(onlyTroop, both, body(day, ""))) {
            UUID f = upload(g, PDF, "application/pdf", "b.pdf");
            JsonNode o = published(g, other + ",\"fileIds\":[\"" + f + "\"]");
            String path = KRAAL + "/" + id(o);
            problem(get(path, cubs), 404, "not-found");
            problem(get(KRAAL + "?before=" + id(o), cubs), 404, "not-found");
            problem(submit("PUT", path, cubs, "{\"version\":" + o.path("version").asLong() + "," + onlyCubs + "}"), 404, "not-found");
            problem(submit("POST", path + "/publish", cubs, "{\"version\":2}"), 404, "not-found");
            problem(submit("POST", path + "/withdraw", cubs, null), 404, "not-found");
            problem(get(path + "/attachments/" + f + "/link", cubs), 404, "not-found");
        }
        JsonNode list = ok(get(KRAAL, cubs));
        assertThat(ids(list.path("announcements"))).containsExactly(shared.toString(), id(mine).toString());
        assertThat(list.path("writesFor").path("allSections").asBoolean()).isFalse();
        assertThat(ids(list.path("writesFor").path("sections"))).containsExactly(g.cubs().toString());
        assertThat(ids(ok(get(KRAAL, session(g.troopCoordinator(), g.id()))).path("announcements"))).hasSize(1);

        // A link already given closes when they stop coordinating it.
        String link = ok(get(one + "/attachments/" + file + "/link", cubs)).path("url").asString();
        permissions.withdraw(List.of(new Tuple(FgaObject.account(g.cubsCoordinator().account()), Relations.COORDINATOR, FgaObject.section(g.cubs()))));
        assertThat(open(link).statusCode()).isEqualTo(403);
        problem(get(KRAAL, cubs), 403, "forbidden");
    }

    @Test
    void from_another_group_nothing_is_seen_written_or_told() throws Exception {
        Group a = group(1);
        Group b = group(1);
        UUID file = upload(a, PDF, "application/pdf", "a.pdf");
        LocalDate day = today(MADRID).plusDays(3);
        JsonNode x = published(a, body(day, ",\"requestConfirmation\":true,\"fileIds\":[\"" + file + "\"]"));
        String mother = mother(b, 0);
        String mine = FAMILY + "/" + id(x);
        assertThat(board(mother).path("pinned")).isEmpty();
        problem(app("GET", mine, mother, null), 404, "not-found");
        problem(app("GET", FAMILY + "?before=" + id(x), mother, null), 404, "not-found");
        problem(app("POST", mine + "/read", mother, null), 404, "not-found");
        problem(app("POST", mine + "/confirm", mother, "{\"version\":1}"), 404, "not-found");
        problem(app("GET", mine + "/attachments/" + file + "/link", mother, null), 404, "not-found");
        String c = coordinator(b);
        String one = KRAAL + "/" + id(x);
        assertThat(ok(get(KRAAL, c)).path("announcements")).isEmpty();
        problem(get(KRAAL + "?before=" + id(x), c), 404, "not-found");
        problem(get(one, c), 404, "not-found");
        problem(submit("PUT", one, c, "{\"version\":2," + body(day, "") + "}"), 404, "not-found");
        problem(submit("POST", one + "/publish", c, "{\"version\":2}"), 404, "not-found");
        problem(submit("POST", one + "/withdraw", c, null), 404, "not-found");
        problem(get(one + "/attachments/" + file + "/link", c), 404, "not-found");
        problem(submit("POST", KRAAL, c, "{\"id\":\"" + id(x) + "\"," + body(day, "") + "}"), 409, "conflict");
        problem(submit("POST", KRAAL, c, "{\"id\":\"" + Ids.newId() + "\"," + body(day, ",\"fileIds\":[\"" + file + "\"]") + "}"), 409,
                "file-not-available");
        problem(submit("POST", "/v1/kraal/announcement-files", c, "{\"id\":\"" + file
                + "\",\"mimeType\":\"application/pdf\",\"size\":10,\"name\":\"a.pdf\"}"), 409, "file-not-available");
        flow();
        assertThat(emails.to(email(a, 0))).hasSize(1);
        assertThat(emails.to(email(b, 0))).isEmpty();
        assertThat(kinds(b.families().get(0).mother())).isEmpty();
    }

    // --- The family home --------------------------------------------------------------------------------------

    @Test
    void the_home_shows_three_pinned_and_how_many_are_unread() throws Exception {
        Group g = group(1);
        String mother = mother(g, 0);
        JsonNode none = ok(app("GET", "/v1/family/home", mother, null)).path("board");
        assertThat(none.path("pinnedTotal").asInt()).isZero();
        assertThat(none.path("unreadNotices").asInt()).isZero();
        List<String> all = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            all.add(id(published(g, body(today(MADRID).plusDays(4 - i), ""))).toString());
        }
        ok(app("POST", FAMILY + "/" + all.get(0) + "/read", mother, null));
        ok(submit("POST", "/v1/kraal/notices", session(g.cubsCoordinator(), g.id()), "{\"id\":\"" + Ids.newId() + "\",\"sectionId\":\""
                + g.cubs() + "\",\"text\":\"Aviso inventado\"}"));
        JsonNode b = ok(app("GET", "/v1/family/home", mother, null)).path("board");
        assertThat(ids(b.path("pinned"))).containsExactly(all.get(3), all.get(2), all.get(1));
        assertThat(b.path("pinnedTotal").asInt()).isEqualTo(4);
        assertThat(b.path("unreadAnnouncements").asInt()).isEqualTo(3);
        assertThat(b.path("unreadNotices").asInt()).isEqualTo(1);
        JsonNode byChild = ok(app("GET", "/v1/family/home?memberId=" + g.families().get(0).stays(), mother, null)).path("board");
        assertThat(byChild.path("unreadNotices").asInt()).isEqualTo(1);
    }
}
