package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SyntheticGroups.Adult;
import app.mikraal.app.testing.SyntheticGroups.Family;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.push.PushChannel.Push;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/**
 * Package 12, third part: what an activity tells the families, whom the kraal reminds and what is left to sign in the
 * home. On whole made-up groups, with the clock at noon unless the hour is the point.
 */
class ActivityNotificationsTest extends SignupFlowTest {

    static Adult mum(Group g, int i) {
        return g.families().get(i).mother();
    }

    HttpResponse<String> remind(String token, UUID activity) throws Exception {
        return submit("POST", KRAAL + "/" + activity + "/remind", token, null);
    }

    /** What the outing of {@link #outing(Group, String)} is, to change something of it. */
    String fields(Group g, String conditions) {
        return outing("Salida a la sierra", forSection(g.cubs()), dates(in(20), in(21)),
                "\"until\":\"" + in(10) + "\"" + (conditions.isEmpty() ? "" : "," + conditions));
    }

    /** What the home says is left to do of the activities: kind, members, deadline. */
    List<String> left(String token) throws Exception {
        List<String> r = new ArrayList<>();
        JsonNode home = ok(app("GET", "/v1/family/home", token, null));
        assertThat(home.path("complete").asBoolean()).isTrue();
        for (JsonNode i : home.path("pending").path("items")) {
            if (i.path("target").path("screen").asString().equals("activity")) {
                assertThat(i.path("target").path("referenceId").asString()).isEqualTo(i.path("reference").path("id").asString());
                r.add(i.path("kind").asString() + " " + i.path("reference").path("name").asString() + " " + i.path("members").size() + " "
                        + i.path("deadline").asString());
            }
        }
        return r;
    }

    // --- Published, changed, cancelled ---------------------------------------------------------------------------

    @Test
    void a_new_activity_is_told_once_to_the_families_it_calls_without_saying_which_one() throws Exception {
        Group g = group(3);
        toSection(g, g.families().get(1).moves(), g.troop());
        toSection(g, g.families().get(1).stays(), g.troop());
        String phone = phone(mother(g, 0));
        JsonNode a = outing(g, "\"priceCents\":2500");
        ok(publish(coordinator(g), a));
        flow();

        assertThat(kinds(mum(g, 0))).isEqualTo("activity-published");
        assertThat(kinds(mum(g, 1))).as("It does not call anyone of theirs").isEmpty();
        assertThat(pushes.to(phone)).hasSize(1);
        Push p = pushes.to(phone).get(0);
        assertThat(p.data()).containsEntry("kind", "activity-published").containsEntry("screen", "activity")
                .containsEntry("referenceId", id(a).toString()).containsEntry("groupId", g.id().toString()).hasSize(4);
        assertThat(emails.to(email(g, 0))).hasSize(1);
        for (String said : List.of(p.title() + p.body(), emails.to(email(g, 0)).get(0).subject() + emails.to(email(g, 0)).get(0).text())) {
            assertThat(said).contains(g.name()).doesNotContain("sierra", PLACE, "25", "Mayor", "Menor", "{");
        }
        later(Duration.ofHours(1));
        send();
        assertThat(emails.to(email(g, 0))).hasSize(1);
    }

    @Test
    void what_takes_no_signups_is_only_in_the_calendar_and_a_council_is_never_told() throws Exception {
        Group g = group(1);
        String token = coordinator(g);
        JsonNode meeting = published(g, "\"type\":\"meeting\",\"title\":\"Reunión\"," + forAll() + "," + dates(in(3), in(3)) + ",\"place\":\"Local\"");
        JsonNode council = published(g, "\"type\":\"council\",\"title\":\"Consejo\"," + forAll() + "," + dates(in(4), in(4)) + ",\"place\":\"Local\"");
        flow();
        assertThat(kinds(mum(g, 0))).isEmpty();
        // A meeting that moves is told to all those it calls: nobody signs up for it.
        ok(edit(token, id(meeting), 2, "\"type\":\"meeting\",\"title\":\"Reunión\"," + forAll() + "," + dates(in(5), in(5)) + ",\"place\":\"Local\""));
        ok(edit(token, id(council), 2, "\"type\":\"council\",\"title\":\"Consejo\"," + forAll() + "," + dates(in(6), in(6)) + ",\"place\":\"Local\""));
        ok(cancel(token, id(council)));
        flow();
        assertThat(kinds(mum(g, 0))).isEqualTo("activity-changed");
        assertThat(emails.to(email(g, 0))).hasSize(1);
        ok(cancel(token, id(meeting)));
        flow();
        assertThat(kinds(mum(g, 0))).isEqualTo("activity-cancelled,activity-changed");
        assertThat(emails.to(email(g, 0))).hasSize(2);
    }

    @Test
    void one_that_starts_taking_signups_is_told_then() throws Exception {
        Group g = group(1);
        String fields = outing("Salida", forSection(g.cubs()), dates(in(9), in(9)), "");
        String without = fields.substring(0, fields.indexOf(",\"signUp\""));
        JsonNode a = published(g, without);
        flow();
        assertThat(kinds(mum(g, 0))).isEmpty();
        ok(edit(coordinator(g), id(a), 2, fields));
        flow();
        assertThat(kinds(mum(g, 0))).isEqualTo("activity-published");
        assertThat(emails.to(email(g, 0))).hasSize(1);
    }

    @Test
    void two_people_reminding_at_once_remind_each_family_once() throws Exception {
        Group g = group(12);
        JsonNode a = outing(g, "");
        String cubs = session(g.cubsCoordinator(), g.id());
        for (Family f : g.families()) {
            ok(onTheSpot(cubs, id(a), f.stays()));
        }
        String coordinator = coordinator(g);
        List<CompletableFuture<HttpResponse<String>>> both = new ArrayList<>();
        for (String who : List.of(cubs, coordinator, cubs, coordinator)) {
            both.add(CompletableFuture.supplyAsync(() -> {
                try {
                    return remind(who, id(a));
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }));
        }
        int reminded = 0;
        for (CompletableFuture<HttpResponse<String>> r : both) {
            JsonNode n = ok(r.join());
            assertThat(n.path("reminded").asInt() + n.path("alreadyRemindedToday").asInt()).isEqualTo(12);
            reminded += n.path("reminded").asInt();
        }
        assertThat(reminded).isEqualTo(12);
        flow();
        assertThat(emails.to(email(g, 11)).stream().filter(e -> e.subject().contains("Falta tu firma"))).hasSize(1);
    }

    @Test
    void what_is_no_longer_news_when_it_leaves_is_not_told() throws Exception {
        Group g = group(3);
        JsonNode a = outing(g, "");
        // One signs everybody up before being told; another loses the right to be told.
        ok(signUp(mother(g, 0), id(a), g.families().get(0).moves(), g.families().get(0).stays()));
        withoutRight(g, 1, g.families().get(1).moves(), "notices");
        withoutRight(g, 1, g.families().get(1).stays(), "notices");
        flow();
        assertThat(outcomes(mum(g, 0), "activity-published")).containsExactly("no-longer-needed");
        assertThat(outcomes(mum(g, 1), "activity-published")).containsExactly("no-longer-receives");
        assertThat(emails.to(email(g, 2))).hasSize(1);
        // Published and cancelled at once: nobody had anything in it, so there is nothing to tell.
        JsonNode b = published(g, outing("Otra", forSection(g.cubs()), dates(in(9), in(9)), ""));
        ok(cancel(coordinator(g), id(b)));
        flow();
        assertThat(emails.to(email(g, 2))).hasSize(1);
        assertThat(kinds(mum(g, 2))).isEqualTo("activity-published,activity-published");
    }

    @Test
    void a_change_of_date_place_or_price_is_told_to_the_families_with_somebody_in_it() throws Exception {
        Group g = group(3);
        String token = coordinator(g);
        JsonNode a = outing(g, "\"places\":1");
        flow();
        ok(signUp(mother(g, 0), id(a), g.families().get(0).stays()));
        ok(wait(mother(g, 1), id(a), g.families().get(1).stays()));
        String places = "\"places\":1";
        // What to bring or a typo is read in the activity.
        ok(edit(token, id(a), 2, fields(g, places).replace("Salida a", "Subida a")));
        flow();
        assertThat(kinds(mum(g, 0))).isEqualTo("activity-published");
        // Two changes in a row leave as one.
        ok(edit(token, id(a), 3, fields(g, places).replace(PLACE, "Otro lugar inventado")));
        ok(edit(token, id(a), 4, fields(g, places + ",\"priceCents\":500").replace(PLACE, "Otro lugar inventado")));
        flow();
        for (int i : List.of(0, 1)) {
            // Whoever is in it now also has something to pay (package 13); whoever waits does not.
            assertThat(kinds(mum(g, i))).isEqualTo("activity-changed,activity-changed,activity-published" + (i == 0 ? ",payment-requested" : ""));
            assertThat(emails.to(email(g, i))).hasSize(i == 0 ? 3 : 2);
            var changes = emails.to(email(g, i)).stream().filter(e -> e.subject().contains("Cambios en una actividad")).toList();
            assertThat(changes).hasSize(1);
            assertThat(changes.get(0).text()).doesNotContain("5,00", "Otro lugar", "sierra");
        }
        assertThat(kinds(mum(g, 2))).as("They are not in it").isEqualTo("activity-published");
        // Whoever signed what was authorized before has it in the home; whoever waits has signed nothing.
        assertThat(left(mother(g, 0))).containsExactly("activity-to-sign-again Salida a la sierra 1 " + in(20));
        assertThat(left(mother(g, 1))).isEmpty();
        ok(authorize(mother(g, 0), id(a), mine(mother(g, 0), id(a), g.families().get(0).stays())));
        assertThat(left(mother(g, 0))).isEmpty();
    }

    @Test
    void a_cancelled_activity_is_told_to_whoever_was_in_it_and_nothing_else_of_it() throws Exception {
        Group g = group(4);
        JsonNode a = outing(g, "\"places\":1");
        flow();
        JsonNode left = only(ok(signUp(mother(g, 2), id(a), g.families().get(2).stays())));
        ok(leave(mother(g, 2), id(left)));
        ok(signUp(mother(g, 0), id(a), g.families().get(0).stays()));
        ok(wait(mother(g, 1), id(a), g.families().get(1).stays()));
        ok(edit(coordinator(g), id(a), 2, fields(g, "\"places\":1").replace(PLACE, "Otro lugar inventado")));
        ok(cancel(coordinator(g), id(a)));
        ok(cancel(coordinator(g), id(a)));
        flow();
        for (int i : List.of(0, 1)) {
            assertThat(outcomes(mum(g, i), "activity-changed")).containsExactly("no-longer-needed");
            assertThat(emails.to(email(g, i))).hasSize(2);
            assertThat(emails.to(email(g, i)).get(1).subject()).contains("ha cancelado una actividad");
        }
        assertThat(kinds(mum(g, 2))).as("They had left").isEqualTo("activity-published");
        assertThat(kinds(mum(g, 3))).isEqualTo("activity-published");
        assertThat(left(mother(g, 0))).isEmpty();
    }

    // --- The night ------------------------------------------------------------------------------------------------

    @Test
    void at_night_only_what_would_be_too_late_in_the_morning_leaves() throws Exception {
        Group g = group(1);
        String token = coordinator(g);
        UUID member = g.families().get(0).stays();
        JsonNode tomorrow = published(g, outing("Mañana", forSection(g.cubs()), dates(in(1), in(1)), ""));
        JsonNode far = published(g, outing("Dentro de mucho", forSection(g.cubs()), dates(in(20), in(20)), ""));
        ok(signUp(mother(g, 0), id(tomorrow), member));
        ok(signUp(mother(g, 0), id(far), member));
        flow();
        int before = emails.to(email(g, 0)).size();
        LocalDate night = in(0);
        goTo(night, MADRID, 22, 30);
        token = coordinator(g);
        ok(cancel(token, id(far)));
        flow();
        assertThat(emails.to(email(g, 0))).as("It is weeks away").hasSize(before);
        // It starts at 10:00.
        ok(cancel(token, id(tomorrow)));
        flow();
        assertThat(emails.to(email(g, 0))).hasSizeGreaterThan(before);
        goTo(night.plusDays(1), MADRID, 8, 0);
        send();
        assertThat(all("select distinct d.status from activities.notification n join activities.notification_delivery d on d.notification_id = n.id"
                + " where n.kind = 'activity-cancelled' and d.channel = 'email' and n.tenant_id = '" + g.id() + "'")).containsExactly("sent");
    }

    @Test
    void a_place_that_would_be_lost_overnight_is_told_at_once() throws Exception {
        Group g = group(4);
        List<String> t = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            t.add(mother(g, i));
        }
        List<UUID> m = g.families().stream().map(Family::stays).toList();
        JsonNode soon = outing(g, "\"places\":1,\"offerHours\":12");
        JsonNode slow = published(g, outing("Otra", forSection(g.cubs()), dates(in(25), in(25)), "\"places\":1,\"offerHours\":48"));
        flow();
        JsonNode one = only(ok(signUp(t.get(0), id(soon), m.get(0))));
        ok(wait(t.get(1), id(soon), m.get(1)));
        JsonNode two = only(ok(signUp(t.get(2), id(slow), m.get(2))));
        ok(wait(t.get(3), id(slow), m.get(3)));
        goTo(in(0), MADRID, 22, 30);
        ok(leave(mother(g, 0), id(one)));
        ok(leave(mother(g, 2), id(two)));
        flow();
        assertThat(outcomes(mum(g, 1), "activity-place-offered")).contains("sent");
        assertThat(outcomes(mum(g, 3), "activity-place-offered")).containsExactly("pending");
    }

    // --- Places offered and on the spot ------------------------------------------------------------------------------

    @Test
    void an_offered_place_is_told_only_to_whoever_it_is_for_and_then_to_the_next() throws Exception {
        Group g = group(4);
        JsonNode a = outing(g, "\"places\":1,\"offerHours\":24");
        flow();
        List<UUID> m = g.families().stream().map(Family::stays).toList();
        JsonNode first = only(ok(signUp(mother(g, 0), id(a), m.get(0))));
        for (int i : List.of(1, 2)) {
            ok(wait(mother(g, i), id(a), m.get(i)));
            later(Duration.ofSeconds(1));
        }
        flow();
        assertThat(kinds(mum(g, 1))).as("Joining the list is their own doing").isEqualTo("activity-published");
        ok(leave(mother(g, 0), id(first)));
        assertThat(left(mother(g, 1))).containsExactly("activity-place-offered Salida a la sierra 1 " + in(1));
        assertThat(left(mother(g, 2))).isEmpty();
        assertThat(left(mother(g, 0))).isEmpty();
        flow();
        assertThat(emails.to(email(g, 1))).hasSize(2);
        assertThat(emails.to(email(g, 1)).get(1).subject()).contains("Hay una plaza para tu familia");
        assertThat(kinds(mum(g, 2))).isEqualTo("activity-published");

        // Nobody answers: it is the next one's. The home does not go on saying it, not even before mikraal expires it.
        later(Duration.ofHours(24));
        assertThat(left(mother(g, 1))).isEmpty();
        assertThat(offers.expire()).isEqualTo(1);
        assertThat(left(mother(g, 2))).hasSize(1);
        // Accepted before the notification leaves: there is nothing to tell.
        ok(authorize(mother(g, 2), id(a), mine(mother(g, 2), id(a), m.get(2))));
        flow();
        assertThat(outcomes(mum(g, 2), "activity-place-offered")).containsExactly("no-longer-needed");
        assertThat(left(mother(g, 2))).isEmpty();
    }

    @Test
    void what_the_kraal_signs_up_on_the_spot_is_told_and_waits_in_the_home_of_whoever_can_sign() throws Exception {
        Group g = group(2);
        JsonNode a = outing(g, "");
        flow();
        String cubs = session(g.cubsCoordinator(), g.id());
        ok(onTheSpot(cubs, id(a), g.families().get(0).stays()));
        ok(onTheSpot(cubs, id(a), g.families().get(0).moves()));
        ok(onTheSpot(cubs, id(a), g.families().get(1).stays()));
        // Until it ends. Two siblings are one row.
        assertThat(left(mother(g, 0))).containsExactly("activity-to-sign Salida a la sierra 2 " + in(21));
        flow();
        assertThat(emails.to(email(g, 0))).as("Two siblings, one email").hasSize(2);
        assertThat(emails.to(email(g, 0)).get(1).text()).contains("falta tu firma").doesNotContain("sierra", "Mayor", "Menor");

        withoutRight(g, 1, g.families().get(1).stays(), "sign");
        assertThat(left(mother(g, 1))).as("They cannot sign").isEmpty();
        JsonNode s = mine(mother(g, 0), id(a), g.families().get(0).stays());
        ok(authorize(mother(g, 0), id(a), s));
        ok(leave(mother(g, 0), id(mine(mother(g, 0), id(a), g.families().get(0).moves()))));
        assertThat(left(mother(g, 0))).isEmpty();
        assertThat(left(mother(group(1), 0))).isEmpty();
    }

    // --- «Recordar a 3 familias» ----------------------------------------------------------------------------------

    @Test
    void the_kraal_reminds_once_a_day_the_families_that_have_to_sign() throws Exception {
        Group g = group(5);
        String cubs = session(g.cubsCoordinator(), g.id());
        List<UUID> m = g.families().stream().map(Family::stays).toList();
        JsonNode a = outing(g, "\"places\":4");
        flow();
        assertThat(signups(cubs, id(a)).path("reminder").path("families").asInt()).isZero();
        assertThat(ok(remind(cubs, id(a))).path("reminded").asInt()).isZero();
        assertThat(signups(cubs, id(a)).path("reminder").path("lastRemindedAt").isMissingNode()).isTrue();

        // Two siblings of one family, one of another, one who has signed and one who waits.
        ok(onTheSpot(cubs, id(a), m.get(0)));
        ok(onTheSpot(cubs, id(a), g.families().get(0).moves()));
        ok(onTheSpot(cubs, id(a), m.get(1)));
        ok(signUp(mother(g, 2), id(a), m.get(2)));
        ok(wait(mother(g, 3), id(a), m.get(3)));
        flow();
        assertThat(signups(cubs, id(a)).path("reminder").path("families").asInt()).isEqualTo(2);
        JsonNode r = ok(remind(cubs, id(a)));
        assertThat(r.path("reminded").asInt()).isEqualTo(2);
        assertThat(r.path("alreadyRemindedToday").asInt()).isZero();
        JsonNode after = signups(cubs, id(a)).path("reminder");
        assertThat(after.path("families").asInt()).as("Nobody left today").isZero();
        assertThat(after.path("lastRemindedAt").asString()).isNotBlank();
        JsonNode again = ok(remind(coordinator(g), id(a)));
        assertThat(again.path("reminded").asInt()).isZero();
        assertThat(again.path("alreadyRemindedToday").asInt()).isEqualTo(2);
        flow();
        for (int i : List.of(0, 1)) {
            assertThat(outcomes(mum(g, i), "activity-reminder")).contains("sent");
            assertThat(emails.to(email(g, i))).hasSize(3);
            assertThat(emails.to(email(g, i)).get(2).subject()).contains("Falta tu firma");
        }
        for (int i : List.of(2, 3, 4)) {
            assertThat(outcomes(mum(g, i), "activity-reminder")).isEmpty();
        }

        // Tomorrow, whoever has signed is left out; and whoever signs before it leaves, too.
        ok(authorize(mother(g, 1), id(a), mine(mother(g, 1), id(a), m.get(1))));
        later(Duration.ofDays(1));
        cubs = session(g.cubsCoordinator(), g.id());
        assertThat(signups(cubs, id(a)).path("reminder").path("families").asInt()).isEqualTo(1);
        assertThat(ok(remind(cubs, id(a))).path("reminded").asInt()).isEqualTo(1);
        for (UUID child : List.of(m.get(0), g.families().get(0).moves())) {
            ok(authorize(mother(g, 0), id(a), mine(mother(g, 0), id(a), child)));
        }
        flow();
        assertThat(emails.to(email(g, 0))).hasSize(3);
    }

    @Test
    void whoever_has_to_sign_again_is_reminded_too_and_the_reminders_can_be_silenced() throws Exception {
        Group g = group(2);
        JsonNode a = outing(g, "");
        for (int i : List.of(0, 1)) {
            ok(signUp(mother(g, i), id(a), g.families().get(i).stays()));
        }
        ok(edit(coordinator(g), id(a), 2, fields(g, "").replace(PLACE, "Otro lugar inventado")));
        flow();
        ok(app("PUT", "/v1/family/notification-preferences", mother(g, 1),
                "{\"preferences\":[{\"type\":\"reminders\",\"push\":false,\"email\":false}]}"));
        assertThat(ok(remind(coordinator(g), id(a))).path("reminded").asInt()).isEqualTo(2);
        flow();
        assertThat(outcomes(mum(g, 0), "activity-reminder")).contains("sent");
        assertThat(outcomes(mum(g, 1), "activity-reminder")).containsExactly("silenced");
    }

    @Test
    void only_whoever_manages_the_activity_reminds_and_while_there_is_time() throws Exception {
        Group g = group(1);
        JsonNode a = outing(g, "");
        String secretary = session(g.secretary(), g.id());
        problem(remind(secretary, id(a)), 403, "forbidden");
        assertThat(signups(secretary, id(a)).path("reminder").isMissingNode()).isTrue();
        problem(remind(session(g.troopCoordinator(), g.id()), id(a)), 404, "not-found");
        problem(remind(mother(g, 0), id(a)), 403, "forbidden");
        problem(remind(coordinator(group(1)), id(a)), 404, "not-found");
        assertThat(remind(null, id(a)).statusCode()).isEqualTo(401);
        JsonNode draft = ok(prepare(coordinator(g), outing("Borrador", forSection(g.cubs()), dates(in(3), in(3)), "")));
        problem(remind(coordinator(g), id(draft)), 404, "not-found");
        JsonNode b = outing(g, "");
        ok(cancel(coordinator(g), id(b)));
        problem(remind(coordinator(g), id(b)), 409, "activity-cancelled");
        assertThat(signups(coordinator(g), id(b)).path("reminder").isMissingNode()).isTrue();
        goTo(in(22), MADRID);
        problem(remind(coordinator(g), id(a)), 409, "activity-finished");
        assertThat(signups(coordinator(g), id(a)).path("reminder").isMissingNode()).isTrue();
    }
}
