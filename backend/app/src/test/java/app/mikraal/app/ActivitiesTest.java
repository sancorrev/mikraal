package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Tuple;
import app.mikraal.app.testing.SyntheticGroups.Family;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.id.Ids;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Package 12, first part: preparing activities, the families' calendar, their authorization and the calendar link. Made-up data. */
class ActivitiesTest extends ActivityFlowTest {

    static final ZoneId CANARY = ZoneId.of("Atlantic/Canary");

    LocalDate in(int days) {
        return today(MADRID).plusDays(days);
    }

    static String general(String title, String forWhom, String dates) {
        return "\"type\":\"general\",\"title\":\"" + title + "\"," + forWhom + "," + dates;
    }

    static String council(String title, LocalDate day) {
        return "\"type\":\"council\",\"title\":\"" + title + "\"," + forAll() + ",\"dates\":{\"startDate\":\"" + day + "\",\"endDate\":\"" + day + "\"}";
    }

    JsonNode month(String token) throws Exception {
        return ok(calendar(token, in(0), in(60), null));
    }

    // --- The families' calendar -------------------------------------------------------------------------------

    @Test
    void a_family_sees_what_is_for_its_sections_and_the_whole_group_once_it_is_published() throws Exception {
        Group g = group(2);
        Family f = g.families().get(0);
        toSection(g, f.moves(), g.troop());
        String mother = mother(g, 0);
        String coordinator = coordinator(g);
        JsonNode draft = ok(prepare(coordinator, general("Fiesta del grupo", forAll(), dates(in(20), in(20)))));
        assertThat(draft.path("status").asString()).isEqualTo("draft");
        published(g, general("Salida de la manada", forSection(g.cubs()), dates(in(5), in(6))));
        JsonNode troop = published(g, general("Raid de la tropa", forSection(g.troop()), dates(in(8), in(8))));
        assertThat(titles(month(mother))).containsExactly("Salida de la manada", "Raid de la tropa");
        assertThat(app("GET", FAMILY + "/" + id(draft), mother, null).statusCode()).isEqualTo(404);

        ok(publish(coordinator, draft));
        JsonNode all = month(mother);
        assertThat(all.path("timeZone").asString()).isEqualTo("Europe/Madrid");
        assertThat(titles(all)).containsExactly("Salida de la manada", "Raid de la tropa", "Fiesta del grupo");
        assertThat(all.path("activities").get(0).path("members")).hasSize(1);
        assertThat(all.path("activities").get(2).path("members")).hasSize(2);
        assertThat(all.path("activities").get(0).path("dates").path("startTime").asString()).isEqualTo("10:00");

        // Only what is for one of them.
        assertThat(titles(ok(calendar(mother, in(0), in(60), f.moves())))).containsExactly("Raid de la tropa", "Fiesta del grupo");
        // What touches any of the days asked, not only what starts in them.
        assertThat(titles(ok(calendar(mother, in(6), in(7), null)))).containsExactly("Salida de la manada");
        // Another family, with nobody in the troop.
        assertThat(titles(month(mother(g, 1)))).containsExactly("Salida de la manada", "Fiesta del grupo");
        assertThat(app("GET", FAMILY + "/" + id(troop), mother(g, 1), null).statusCode()).isEqualTo(404);
    }

    @Test
    void a_council_never_reaches_a_family() throws Exception {
        Group g = group(1);
        String mother = mother(g, 0);
        JsonNode council = published(g, council("Consejo secreto", in(4)));
        assertThat(titles(month(mother))).isEmpty();
        assertThat(app("GET", FAMILY + "/" + id(council), mother, null).statusCode()).isEqualTo(404);
        String url = link(mother);
        assertThat(open(url).body()).doesNotContain("Consejo");
        // The kraal does see it.
        JsonNode list = ok(get(KRAAL + "?from=" + in(0) + "&to=" + in(30), session(g.troopCoordinator(), g.id())));
        assertThat(titles(list)).containsExactly("Consejo secreto");
        // Nor does it take sign-ups.
        problem(prepare(coordinator(g), council("Consejo", in(4)) + ",\"place\":\"Local\",\"signUp\":{}"), 400, "invalid-request");
    }

    @Test
    void one_the_group_cancelled_stays_as_cancelled() throws Exception {
        Group g = group(1);
        String mother = mother(g, 0);
        JsonNode a = published(g, outing("Salida al monte", forAll(), dates(in(9), in(9)), ""));
        JsonNode cancelled = ok(cancel(coordinator(g), id(a)));
        assertThat(cancelled.path("status").asString()).isEqualTo("cancelled");
        assertThat(ok(cancel(coordinator(g), id(a))).path("version")).isEqualTo(cancelled.path("version"));
        assertThat(month(mother).path("activities").get(0).path("status").asString()).isEqualTo("cancelled");
        JsonNode seen = family(mother, id(a));
        assertThat(seen.path("signUp").path("open").asBoolean()).isFalse();
        assertThat(seen.path("signUp").path("closedReason").asString()).isEqualTo("cancelled");
        // A discarded draft, never.
        JsonNode draft = ok(prepare(coordinator(g), general("Borrador", forAll(), dates(in(9), in(9)))));
        ok(cancel(coordinator(g), id(draft)));
        assertThat(titles(month(mother))).containsExactly("Salida al monte");
        problem(publish(coordinator(g), draft), 409, "activity-cancelled");
    }

    @Test
    void a_guardian_without_the_right_to_sign_sees_it_and_who_can() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        toSection(g, f.moves(), g.troop());
        withoutRight(g, 0, f.stays(), "sign");
        String mother = mother(g, 0);
        JsonNode a = published(g, outing("Acampada", forSection(g.cubs()), dates(in(9), in(10)), "\"priceCents\":2500,\"places\":20"));
        JsonNode seen = family(mother, id(a));
        assertThat(seen.path("signUp").path("open").asBoolean()).isTrue();
        assertThat(seen.path("signUp").path("priceCents").asInt()).isEqualTo(2500);
        assertThat(seen.path("place").asString()).isEqualTo(PLACE);
        assertThat(seen.path("organizer").path("name").asString()).isEqualTo("Coordina");
        JsonNode called = memberOf(seen, f.stays());
        assertThat(called.path("called").asBoolean()).isTrue();
        assertThat(called.path("canSignUp").asBoolean()).isFalse();
        assertThat(called.path("reason").asString()).isEqualTo("missing-right");
        assertThat(called.path("whoCanSign")).hasSize(1);
        assertThat(called.path("whoCanSign").get(0).asString()).startsWith("Padre 0");
        JsonNode day = month(mother).path("activities").get(0);
        assertThat(memberOf(day, f.stays()).path("canSignUp").asBoolean()).isFalse();
        assertThat(day.path("signUp").propertyNames()).as("What it costs is in the activity").containsExactly("open");
        JsonNode other = memberOf(seen, f.moves());
        assertThat(other.path("called").asBoolean()).isFalse();
        assertThat(other.path("reason").asString()).isEqualTo("other-section");
        assertThat(other.path("whoCanSign")).isEmpty();
        assertThat(authorization(mother, id(a), f.stays()).path("canSign").asBoolean()).isFalse();
    }

    @Test
    void whoever_only_picks_them_up_follows_none_of_their_activities() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        JsonNode a = published(g, outing("Acampada", forAll(), dates(in(9), in(10)), ""));
        for (UUID member : List.of(f.moves(), f.stays())) {
            for (String right : List.of("view", "sign", "pay", "notices")) {
                withoutRight(g, 0, member, right);
            }
        }
        String mother = mother(g, 0);
        assertThat(titles(month(mother))).isEmpty();
        assertThat(app("GET", FAMILY + "/" + id(a), mother, null).statusCode()).isEqualTo(404);
        problem(calendar(mother, in(0), in(9), f.stays()), 404, "not-found");
        problem(app("POST", "/v1/family/calendar-link", mother, null), 403, "forbidden");
    }

    @Test
    void the_days_to_sign_up_go_by_the_clock_of_the_group() throws Exception {
        LocalDate day = today(CANARY).plusDays(3);
        Group g = group(1, today(CANARY).plusDays(30), CANARY);
        JsonNode a = published(g, outing("Salida a la playa", forAll(), dates(day, day), "\"until\":\"" + day.minusDays(1) + "\""));
        String mother = mother(g, 0);
        // Already the next day in Madrid; not yet in the Canary Islands.
        goTo(day.minusDays(1), CANARY, 23, 30);
        assertThat(family(mother, id(a)).path("signUp").path("open").asBoolean()).isTrue();
        JsonNode inCalendar = ok(calendar(mother, day, day, null)).path("activities").get(0);
        assertThat(inCalendar.path("signUp").path("open").asBoolean()).isTrue();
        assertThat(inCalendar.path("signUp").path("until").asString()).isEqualTo(day.minusDays(1).toString());
        assertThat(memberOf(inCalendar, g.families().get(0).stays()).path("canSignUp").asBoolean()).isTrue();
        goTo(day, CANARY, 0, 0);
        assertThat(ok(calendar(mother, day, day, null)).path("activities").get(0).path("signUp").path("open").asBoolean()).isFalse();
        JsonNode closed = family(mother, id(a)).path("signUp");
        assertThat(closed.path("open").asBoolean()).isFalse();
        assertThat(closed.path("closedReason").asString()).isEqualTo("deadline-passed");
        assertThat(family(mother, id(a)).path("timeZone").asString()).isEqualTo("Atlantic/Canary");
        goTo(day, CANARY, 10, 0);
        assertThat(family(mother, id(a)).path("signUp").path("closedReason").asString()).isEqualTo("started");
    }

    @Test
    void what_is_asked_of_the_calendar_has_a_limit() throws Exception {
        Group g = group(1);
        String mother = mother(g, 0);
        problem(calendar(mother, in(5), in(4), null), 400, "invalid-request");
        problem(calendar(mother, in(0), in(401), null), 400, "invalid-request");
        assertThat(app("GET", "/v1/family/calendar", mother, null).statusCode()).isEqualTo(400);
    }

    // --- The authorization ------------------------------------------------------------------------------------

    @Test
    void the_authorization_names_the_activity_its_dates_and_its_place() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String coordinator = coordinator(g);
        LocalDate day = LocalDate.of(in(40).getYear() + 1, 3, 20);
        JsonNode a = ok(prepare(coordinator, outing("Acampada {place}", forAll(), dates(day, day.plusDays(1)),
                "\"authorizationDetails\":\"Se bañarán en el río.\"")));
        JsonNode preview = ok(get(KRAAL + "/" + id(a) + "/authorization", coordinator)).path("texts");
        assertThat(preview).hasSize(1);
        assertThat(preview.get(0).path("language").asString()).isEqualTo("es-ES");
        ok(publish(coordinator, a));
        assertThat(ok(get(KRAAL + "/" + id(a) + "/authorization", coordinator)).path("texts")).isEqualTo(preview);

        JsonNode t = authorization(mother(g, 0), id(a), f.stays());
        String text = t.path("text").asString();
        assertThat(text).contains("BORRADOR").contains("Acampada {place}").contains(PLACE)
                .contains("20 de marzo de " + day.getYear() + ", 10:00").contains("21 de marzo de " + day.getYear() + ", 18:00")
                .endsWith("Se bañarán en el río.").isEqualTo(preview.get(0).path("guardian").asString());
        assertThat(t.path("sha256").asString()).isEqualTo(HexFormat.of().formatHex(
                MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8))));
        assertThat(t.path("wording").asString()).isEqualTo("guardian");
        assertThat(t.path("version").asInt()).isEqualTo(1);
        assertThat(t.path("canSign").asBoolean()).isTrue();

        adult(g, f.moves());
        JsonNode onBehalf = authorization(mother(g, 0), id(a), f.moves());
        assertThat(onBehalf.path("wording").asString()).isEqualTo("on-behalf");
        assertThat(onBehalf.path("text").asString()).isEqualTo(preview.get(0).path("onBehalf").asString());
    }

    @Test
    void whoever_prepares_one_reads_the_authorization_before_saving_it() throws Exception {
        Group g = group(1);
        String coordinator = coordinator(g);
        String dates = dates(in(9), in(10));
        JsonNode unsaved = ok(preview(coordinator, null, "Acampada", dates, PLACE));
        assertThat(unsaved.path("signaturesToRepeat").asInt()).isZero();
        assertThat(unsaved.path("texts").get(0).path("guardian").asString()).contains("BORRADOR").contains("Acampada").contains(PLACE);
        JsonNode a = ok(prepare(coordinator, outing("Acampada", forSection(g.cubs()), dates, "")));
        assertThat(ok(get(KRAAL + "/" + id(a) + "/authorization", coordinator)).path("texts")).isEqualTo(unsaved.path("texts"));
        assertThat(ok(preview(coordinator, id(a), "Acampada", dates, "Otro lugar")).path("signaturesToRepeat").asInt()).as("A draft").isZero();
        wrong(preview(coordinator, null, " ", dates(in(9), in(8)), ""), "title", "endDate", "place");

        // Whoever prepares some section's, a new one; and only theirs to edit.
        ok(preview(session(g.troopCoordinator(), g.id()), null, "Acampada", dates, PLACE));
        problem(preview(session(g.troopCoordinator(), g.id()), id(a), "Acampada", dates, PLACE), 404, "not-found");
        ok(preview(session(g.cubsCoordinator(), g.id()), id(a), "Acampada", dates, PLACE));
        ok(publish(coordinator, a));
        problem(preview(session(g.secretary(), g.id()), id(a), "Acampada", dates, PLACE), 403, "forbidden");
        problem(preview(session(g.secretary(), g.id()), null, "Acampada", dates, PLACE), 403, "forbidden");
    }

    @Test
    void only_what_was_authorized_asks_for_a_new_authorization_to_be_signed() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String coordinator = coordinator(g);
        String mother = mother(g, 0);
        JsonNode a = published(g, outing("Acampda", forAll(), dates(in(9), in(10)), ""));
        UUID first = UUID.fromString(authorization(mother, id(a), f.stays()).path("versionId").asString());
        // The price is not in it.
        a = ok(edit(coordinator, id(a), 2, outing("Acampda", forAll(), dates(in(9), in(10)), "\"priceCents\":500")));
        assertThat(authorization(mother, id(a), f.stays()).path("versionId").asString()).isEqualTo(first.toString());
        assertThat(minVersion(g, a)).isEqualTo("1");
        // The title is corrected: a new text, but nobody signs again.
        a = ok(edit(coordinator, id(a), 3, outing("Acampada", forAll(), dates(in(9), in(10)), "\"priceCents\":500")));
        assertThat(authorization(mother, id(a), f.stays()).path("version").asInt()).isEqualTo(2);
        assertThat(minVersion(g, a)).isEqualTo("1");
        // Another day.
        a = ok(edit(coordinator, id(a), 4, outing("Acampada", forAll(), dates(in(16), in(17)), "\"priceCents\":500")));
        assertThat(authorization(mother, id(a), f.stays()).path("version").asInt()).isEqualTo(3);
        assertThat(minVersion(g, a)).isEqualTo("3");
        ok(edit(coordinator, id(a), 5, outing("Acampada de primavera", forAll(), dates(in(16), in(17)), "\"priceCents\":500")));
        assertThat(minVersion(g, a)).isEqualTo("3");
    }

    static String minVersion(Group g, JsonNode activity) throws Exception {
        return all("select authorization_min_version from activities.activity where id = '" + id(activity) + "'").get(0);
    }

    @Test
    void it_is_not_one_of_the_groups_documents() throws Exception {
        Group g = group(1);
        UUID member = g.families().get(0).stays();
        String mother = mother(g, 0);
        String coordinator = coordinator(g);
        String documentsBefore = ok(app("GET", "/v1/family/children/" + member + "/documents", mother, null)).toString();
        String typesBefore = ok(get("/v1/kraal/document-types", coordinator)).toString();
        JsonNode a = published(g, outing("Acampada", forAll(), dates(in(9), in(10)), ""));
        assertThat(ok(app("GET", "/v1/family/children/" + member + "/documents", mother, null)).toString()).isEqualTo(documentsBefore);
        assertThat(ok(get("/v1/kraal/document-types", coordinator)).toString()).isEqualTo(typesBefore);
        problem(app("GET", "/v1/family/documents/" + id(a) + "/text?memberId=" + member, mother, null), 404, "not-found");
        problem(get("/v1/kraal/document-types/" + id(a) + "/versions", coordinator), 404, "not-found");
        // Nor can it be signed without signing up.
        JsonNode t = authorization(mother, id(a), member);
        problem(app("POST", "/v1/family/signatures", mother, "{\"versionId\":\"" + t.path("versionId").asString() + "\",\"language\":\"es-ES\","
                + "\"wording\":\"guardian\",\"sha256\":\"" + t.path("sha256").asString() + "\",\"items\":[{\"id\":\"" + Ids.newId()
                + "\",\"memberId\":\"" + member + "\"}]}"), 404, "not-found");
    }

    @Test
    void without_sign_ups_there_is_no_authorization() throws Exception {
        Group g = group(1);
        JsonNode a = published(g, general("Fiesta", forAll(), dates(in(3), in(3))));
        assertThat(family(mother(g, 0), id(a)).has("signUp")).isFalse();
        problem(app("GET", FAMILY + "/" + id(a) + "/authorization?memberId=" + g.families().get(0).stays(), mother(g, 0), null), 404, "not-found");
        problem(get(KRAAL + "/" + id(a) + "/authorization", coordinator(g)), 404, "not-found");
        JsonNode cubs = published(g, outing("Acampada", forSection(g.troop()), dates(in(9), in(10)), ""));
        problem(app("GET", FAMILY + "/" + id(cubs) + "/authorization?memberId=" + g.families().get(0).stays(), mother(g, 0), null), 404, "not-found");
    }

    // --- The calendar link ------------------------------------------------------------------------------------

    String link(String token) throws Exception {
        String url = ok(app("POST", "/v1/family/calendar-link", token, null)).path("url").asString();
        assertThat(url).endsWith(".ics");
        return url;
    }

    HttpResponse<String> open(String url) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create(url)).GET().build(), HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void the_link_has_the_dates_and_the_place_but_nobodys_name() throws Exception {
        Group g = group(1, today(CANARY).plusDays(30), CANARY);
        LocalDate day = LocalDate.of(today(CANARY).plusDays(1).getYear() + 1, 1, 15);
        goTo(day.minusDays(20), CANARY);
        JsonNode a = published(g, outing("Salida, al monte; con \\\"todo\\\" lo que hace falta para pasar un gran día en la montaña", forSection(g.cubs()),
                dates(day, day), ""));
        published(g, general("Fin de semana entero", forAll(), "\"dates\":{\"startDate\":\"" + day.plusDays(2) + "\",\"endDate\":\"" + day.plusDays(3) + "\"}"));
        String mother = mother(g, 0);
        assertThat(ok(app("GET", "/v1/family/calendar-link", mother, null)).path("active").asBoolean()).isFalse();
        String url = link(mother);
        JsonNode state = ok(app("GET", "/v1/family/calendar-link", mother, null));
        assertThat(state.path("active").asBoolean()).isTrue();
        assertThat(state.toString()).doesNotContain(url.substring(url.lastIndexOf('/') + 1, url.length() - 4));

        HttpResponse<String> r = open(url);
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(r.headers().firstValue("Content-Type").orElseThrow()).startsWith("text/calendar");
        assertThat(r.headers().firstValue("Cache-Control").orElseThrow()).contains("no-store");
        assertThat(r.body().split("\r\n")).allSatisfy(line -> assertThat(line.getBytes(StandardCharsets.UTF_8).length).isLessThanOrEqualTo(75));
        String ics = r.body().replace("\r\n ", "");
        String compact = day.toString().replace("-", "");
        assertThat(ics).startsWith("BEGIN:VCALENDAR\r\n").endsWith("END:VCALENDAR\r\n").contains("UID:" + id(a) + "@mikraal")
                .contains("SUMMARY:Salida\\, al monte\\; con \"todo\" lo que hace falta").contains("LOCATION:" + PLACE)
                .contains("DTSTART:" + compact + "T100000Z").contains("DTEND:" + compact + "T180000Z")
                .contains("DTSTART;VALUE=DATE:" + day.plusDays(2).toString().replace("-", ""))
                .contains("DTEND;VALUE=DATE:" + day.plusDays(4).toString().replace("-", ""))
                .doesNotContain("Peque").doesNotContain("Mayor").doesNotContain("Madre").doesNotContain("Coordina")
                .doesNotContain(g.families().get(0).stays().toString());

        ok(cancel(coordinator(g), id(a)));
        assertThat(open(url).body()).contains("STATUS:CANCELLED");
    }

    @Test
    void revoking_the_link_or_changing_it_stops_the_one_before_at_once() throws Exception {
        Group g = group(1);
        published(g, general("Fiesta", forAll(), dates(in(3), in(3))));
        String mother = mother(g, 0);
        String first = link(mother);
        assertThat(open(first).body()).contains("SUMMARY:Fiesta");
        String second = link(mother);
        assertThat(open(first).statusCode()).isEqualTo(404);
        assertThat(open(second).statusCode()).isEqualTo(200);
        assertThat(app("DELETE", "/v1/family/calendar-link", mother, null).statusCode()).isEqualTo(204);
        HttpResponse<String> gone = open(second);
        problem(gone, 404, "not-found");
        assertThat(app("DELETE", "/v1/family/calendar-link", mother, null).statusCode()).isEqualTo(204);
        assertThat(ok(app("GET", "/v1/family/calendar-link", mother, null)).path("active").asBoolean()).isFalse();
        problem(open(second.replace(second.substring(second.lastIndexOf('/') + 1), "nothing.ics")), 404, "not-found");
    }

    @Test
    void the_link_shows_what_its_owner_can_see_when_it_is_opened() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        published(g, general("Fiesta", forAll(), dates(in(3), in(3))));
        JsonNode cubs = published(g, general("Salida de la manada", forSection(g.cubs()), dates(in(4), in(4))));
        String url = link(mother(g, 0));
        assertThat(open(url).body()).contains("SUMMARY:Salida de la manada").contains("SUMMARY:Fiesta");
        toSection(g, f.moves(), g.troop());
        toSection(g, f.stays(), g.troop());
        assertThat(open(url).body()).doesNotContain(id(cubs).toString()).contains("SUMMARY:Fiesta");
        for (UUID member : List.of(f.moves(), f.stays())) {
            for (String right : List.of("view", "sign", "pay", "notices")) {
                withoutRight(g, 0, member, right);
            }
        }
        assertThat(open(url).body()).doesNotContain("BEGIN:VEVENT");
    }

    @Test
    void the_link_is_never_stored() throws Exception {
        Group g = group(1);
        String url = link(mother(g, 0));
        String token = url.substring(url.lastIndexOf('/') + 1, url.length() - 4);
        assertThat(token.length()).isGreaterThanOrEqualTo(43);
        assertThat(all("select token_sha256 from activities.calendar_link where account_id = '" + g.families().get(0).mother().account() + "'"))
                .containsExactly(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8))));
    }

    // --- The kraal prepares them ------------------------------------------------------------------------------

    @Test
    void a_sections_coordinator_prepares_theirs_and_the_group_coordination_anyones() throws Exception {
        Group g = group(1);
        String cubs = session(g.cubsCoordinator(), g.id());
        String troop = session(g.troopCoordinator(), g.id());
        String secretary = session(g.secretary(), g.id());
        JsonNode mine = ok(prepare(cubs, general("De la manada", forSection(g.cubs()), dates(in(3), in(3)))));
        assertThat(mine.path("canManage").asBoolean()).isTrue();
        problem(prepare(cubs, general("De todos", forAll(), dates(in(3), in(3)))), 403, "forbidden");
        problem(prepare(cubs, general("De la tropa", forSection(g.troop()), dates(in(3), in(3)))), 403, "forbidden");
        problem(prepare(secretary, general("De todos", forAll(), dates(in(3), in(3)))), 403, "forbidden");
        String range = "?from=" + in(0) + "&to=" + in(30);
        // A draft, only for whoever manages it.
        assertThat(titles(ok(get(KRAAL + range, cubs)))).containsExactly("De la manada");
        assertThat(titles(ok(get(KRAAL + range, coordinator(g))))).containsExactly("De la manada");
        assertThat(titles(ok(get(KRAAL + range, secretary)))).isEmpty();
        problem(get(KRAAL + "/" + id(mine), secretary), 404, "not-found");
        ok(publish(cubs, mine));
        JsonNode seen = ok(get(KRAAL + range, secretary));
        assertThat(titles(seen)).containsExactly("De la manada");
        assertThat(seen.path("activities").get(0).path("canManage").asBoolean()).isFalse();
        assertThat(seen.path("managesFor").path("allSections").asBoolean()).isFalse();
        assertThat(seen.path("managesFor").path("sections")).isEmpty();
        // Another section's, not even seen; one of the whole group, seen but not touched.
        assertThat(titles(ok(get(KRAAL + range, troop)))).isEmpty();
        problem(get(KRAAL + "/" + id(mine), troop), 404, "not-found");
        problem(cancel(troop, id(mine)), 404, "not-found");
        problem(cancel(secretary, id(mine)), 403, "forbidden");
        JsonNode everyone = published(g, general("De todos", forAll(), dates(in(4), in(4))));
        assertThat(ok(get(KRAAL + "/" + id(everyone), troop)).path("canManage").asBoolean()).isFalse();
        problem(cancel(troop, id(everyone)), 403, "forbidden");
        problem(edit(troop, id(everyone), 2, general("Mía", forSection(g.troop()), dates(in(4), in(4)))), 403, "forbidden");
        problem(edit(cubs, id(mine), 2, general("De todos", forAll(), dates(in(3), in(3)))), 403, "forbidden");
        assertThat(titles(ok(get(KRAAL + range + "&status=draft", coordinator(g))))).isEmpty();
        assertThat(ok(get(KRAAL + range, coordinator(g))).path("managesFor").path("sections")).hasSize(2);
    }

    @Test
    void neither_a_family_nor_nobody_nor_another_group() throws Exception {
        Group g = group(1);
        Group other = group(1);
        String range = "?from=" + in(0) + "&to=" + in(30);
        JsonNode a = published(g, outing("Acampada", forAll(), dates(in(9), in(10)), ""));
        UUID id = id(a);
        String fields = general("Otra", forAll(), dates(in(3), in(3)));
        String mother = app.mikraal.app.testing.Tokens.withSecondFactor(g.families().get(0).mother().subject(), sid());
        ok(submit("PUT", "/v1/session/context", mother, "{\"groupId\":\"" + g.id() + "\"}"));
        for (HttpResponse<String> r : List.of(get(KRAAL + range, mother), get(KRAAL + "/" + id, mother), prepare(mother, fields),
                edit(mother, id, 2, fields), publish(mother, a), cancel(mother, id), get(KRAAL + "/" + id + "/authorization", mother),
                preview(mother, null, "Otra", dates(in(3), in(3)), PLACE), preview(mother, id, "Otra", dates(in(3), in(3)), PLACE))) {
            problem(r, 403, "forbidden");
        }
        for (HttpResponse<String> r : List.of(get(KRAAL + range, null), get(KRAAL + "/" + id, null), prepare(null, fields),
                edit(null, id, 2, fields), publish(null, a), cancel(null, id), get(KRAAL + "/" + id + "/authorization", null),
                preview(null, null, "Otra", dates(in(3), in(3)), PLACE),
                calendar(null, in(0), in(9), null), app("GET", FAMILY + "/" + id, null, null),
                app("GET", FAMILY + "/" + id + "/authorization?memberId=" + g.families().get(0).stays(), null, null),
                app("GET", "/v1/family/calendar-link", null, null), app("POST", "/v1/family/calendar-link", null, null),
                app("DELETE", "/v1/family/calendar-link", null, null))) {
            problem(r, 401, "unauthenticated");
        }
        String there = coordinator(other);
        assertThat(titles(ok(get(KRAAL + range, there)))).isEmpty();
        for (HttpResponse<String> r : List.of(get(KRAAL + "/" + id, there), edit(there, id, 2, fields), publish(there, a), cancel(there, id),
                get(KRAAL + "/" + id + "/authorization", there), preview(there, id, "Otra", dates(in(3), in(3)), PLACE))) {
            problem(r, 404, "not-found");
        }
        problem(prepare(there, general("Otra", forSection(g.cubs()), dates(in(3), in(3)))), 400, "invalid-request");
        // The same id in another group says nothing of whose it is.
        problem(submit("POST", KRAAL, there, "{\"id\":\"" + id + "\"," + fields + "}"), 409, "conflict");
        String motherThere = mother(other, 0);
        assertThat(titles(month(motherThere))).isEmpty();
        problem(app("GET", FAMILY + "/" + id, motherThere, null), 404, "not-found");
        problem(app("GET", FAMILY + "/" + id + "/authorization?memberId=" + g.families().get(0).stays(), motherThere, null), 404, "not-found");
        assertThat(open(link(motherThere)).body()).doesNotContain("Acampada");
    }

    @Test
    void what_is_wrong_comes_by_its_name() throws Exception {
        Group g = group(1);
        String c = coordinator(g);
        wrong(prepare(c, general("", forAll(), dates(in(3), in(3)))), "title");
        wrong(prepare(c, general("Fiesta", "\"allSections\":true,\"sectionIds\":[\"" + g.cubs() + "\"]", dates(in(3), in(3)))), "sectionIds");
        wrong(prepare(c, general("Fiesta", "\"allSections\":false", dates(in(3), in(3)))), "sectionIds");
        wrong(prepare(c, general("Fiesta", forAll(), dates(in(3), in(2)))), "endDate");
        wrong(prepare(c, general("Fiesta", forAll(), dates(in(-3), in(-3)))), "endDate");
        wrong(prepare(c, general("Fiesta", forAll(), "\"dates\":{\"startDate\":\"" + in(3) + "\",\"startTime\":\"10:00\",\"endDate\":\"" + in(3)
                + "\",\"endTime\":\"10:00\"}")), "endTime");
        wrong(prepare(c, general("Fiesta", forAll(), "\"dates\":{\"startDate\":\"" + in(3) + "\",\"endDate\":\"" + in(3)
                + "\",\"endTime\":\"10:00\"}")), "endTime");
        wrong(prepare(c, general("Fiesta", forAll(), "\"dates\":{\"startDate\":\"" + in(3) + "\",\"startTime\":\"25:00\",\"endDate\":\"" + in(3)
                + "\"}")), "startTime");
        wrong(prepare(c, "\"type\":\"party\",\"title\":\"Fiesta\"," + forAll() + "," + dates(in(3), in(3))), "type");
        wrong(prepare(c, general("Fiesta", forAll(), dates(in(3), in(3))) + ",\"signUp\":{}"), "place");
        wrong(prepare(c, outing("Salida", forAll(), dates(in(3), in(3)), "\"until\":\"" + in(4) + "\",\"priceCents\":-1,\"places\":0,"
                + "\"waitlist\":\"raffle\",\"offerHours\":1,\"authorizationDetails\":\"" + "a".repeat(2001) + "\"")),
                "until", "priceCents", "places", "waitlist", "offerHours", "authorizationDetails");
        wrong(prepare(c, outing("Salida", forAll(), dates(in(3), in(3)), "\"until\":\"" + in(-1) + "\"")), "until");
        // Prepared in time and published too late.
        JsonNode a = ok(prepare(c, outing("Salida", forAll(), dates(in(5), in(5)), "\"until\":\"" + in(2) + "\"")));
        later(Duration.ofDays(3));
        wrong(publish(coordinator(g), a), "until");
        later(Duration.ofDays(10));
        wrong(publish(coordinator(g), a), "startDate", "endDate", "until");
    }

    static void wrong(HttpResponse<String> r, String... fields) {
        assertThat(r.statusCode()).as(r.body()).isEqualTo(400);
        JsonNode p = read(r);
        assertThat(p.path("code").asString()).isEqualTo("invalid-request");
        List<String> got = new java.util.ArrayList<>();
        p.path("fields").forEach(f -> got.add(f.asString()));
        assertThat(got).containsExactlyInAnyOrder(fields);
    }

    @Test
    void creating_is_idempotent_and_editing_does_not_step_on_another_edit() throws Exception {
        Group g = group(1);
        String c = coordinator(g);
        UUID id = Ids.newId();
        String fields = outing("Salida", forAll(), dates(in(3), in(3)), "\"places\":10");
        JsonNode a = ok(submit("POST", KRAAL, c, "{\"id\":\"" + id + "\"," + fields + "}"));
        assertThat(a.path("signUp").path("offerHours").asInt()).isEqualTo(48);
        assertThat(a.path("signUp").path("waitlist").asString()).isEqualTo("arrival");
        assertThat(ok(submit("POST", KRAAL, c, "{\"id\":\"" + id + "\"," + fields + "}"))).isEqualTo(a);
        problem(submit("POST", KRAAL, c, "{\"id\":\"" + id + "\"," + fields.replace("Salida", "Otra") + "}"), 409, "conflict");
        JsonNode edited = ok(edit(c, id, 1, fields.replace("Salida", "Otra")));
        assertThat(edited.path("version").asInt()).isEqualTo(2);
        HttpResponse<String> late = edit(c, id, 1, fields.replace("Salida", "Tercera"));
        problem(late, 409, "activity-changed");
        assertThat(read(late).path("version").asInt()).isEqualTo(2);
        problem(publish(c, a), 409, "activity-changed");
        // With nothing new, nothing changes.
        assertThat(ok(edit(c, id, 2, fields.replace("Salida", "Otra")))).isEqualTo(edited);
        JsonNode published = ok(publish(c, edited));
        assertThat(ok(publish(c, a))).isEqualTo(published);
        assertThat(all("select count(*) from activities.outbox where type = 'activities.activity-published.v1' and tenant_id = '" + g.id() + "'"))
                .containsExactly("1");
    }

    @Test
    void once_published_its_type_its_sections_and_its_sign_ups_stay() throws Exception {
        Group g = group(1);
        String c = coordinator(g);
        JsonNode a = published(g, outing("Salida", forAll(), dates(in(3), in(3)), ""));
        HttpResponse<String> r = edit(c, id(a), 2, general("Salida", forSection(g.cubs()), dates(in(3), in(3))));
        problem(r, 409, "activity-field-fixed");
        List<String> fields = new java.util.ArrayList<>();
        read(r).path("fields").forEach(f -> fields.add(f.asString()));
        assertThat(fields).containsExactlyInAnyOrder("type", "sectionIds", "signUp");
        // It can start taking them.
        JsonNode party = published(g, general("Fiesta", forAll(), dates(in(3), in(3))));
        ok(edit(c, id(party), 2, general("Fiesta", forAll(), dates(in(3), in(3))) + ",\"place\":\"Local\",\"signUp\":{}"));
        assertThat(family(mother(g, 0), id(party)).path("signUp").path("open").asBoolean()).isTrue();
        assertThat(authorization(mother(g, 0), id(party), g.families().get(0).stays()).path("version").asInt()).isEqualTo(1);
        // The deadline passed is only in the way if it is touched.
        JsonNode b = published(g, outing("Raid", forAll(), dates(in(5), in(5)), "\"until\":\"" + in(1) + "\""));
        later(Duration.ofDays(3));
        c = coordinator(g);
        ok(edit(c, id(b), 2, outing("Raid largo", forAll(), dates(in(2), in(2)), "\"until\":\"" + in(-2) + "\"")));
        later(Duration.ofDays(5));
        c = coordinator(g);
        problem(edit(c, id(b), 3, outing("Raid", forAll(), dates(in(2), in(2)), "")), 409, "activity-finished");
        problem(cancel(c, id(b)), 409, "activity-finished");
        problem(cancel(c, id(a)), 409, "activity-finished");
    }

    @Test
    void whoever_coordinates_two_sections_of_an_activity_prepares_it_and_with_one_of_them_does_not() throws Exception {
        Group g = group(1);
        permissions.grant(List.of(Tuple.of(FgaObject.account(g.cubsCoordinator().account()), Relations.COORDINATOR, FgaObject.section(g.troop()))));
        String both = "\"allSections\":false,\"sectionIds\":[\"" + g.cubs() + "\",\"" + g.troop() + "\"]";
        JsonNode a = ok(prepare(session(g.cubsCoordinator(), g.id()), general("De las dos", both, dates(in(3), in(3)))));
        String troop = session(g.troopCoordinator(), g.id());
        problem(prepare(troop, general("De las dos", both, dates(in(3), in(3)))), 403, "forbidden");
        problem(get(KRAAL + "/" + id(a), troop), 404, "not-found");
        ok(publish(session(g.cubsCoordinator(), g.id()), a));
        assertThat(ok(get(KRAAL + "/" + id(a), troop)).path("canManage").asBoolean()).isFalse();
    }
}
