package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import app.mikraal.app.testing.SyntheticGroups.Family;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.id.Ids;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/**
 * Package 12, second part: signing up by signing the authorization, the places, the waiting list, the places offered, on the
 * spot, and cancelling. Made-up data.
 */
class ActivitySignupsTest extends SignupFlowTest {

    // --- Signing up --------------------------------------------------------------------------------------------

    @Test
    void two_siblings_are_signed_up_by_signing_once() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        JsonNode a = outing(g, "\"places\":5");
        List<String> items = List.of(item(Ids.newId(), f.moves()), item(Ids.newId(), f.stays()));
        JsonNode text = authorization(mother, id(a), f.moves());

        JsonNode r = ok(signUpWith(mother, id(a), text, items));
        assertThat(r.path("signups")).hasSize(2);
        for (JsonNode s : r.path("signups")) {
            assertThat(status(s)).isEqualTo("accepted");
            assertThat(s.path("authorization").asString()).isEqualTo("signed");
            assertThat(s.path("complete").asBoolean()).isTrue();
            assertThat(s.path("canCancel").asBoolean()).isTrue();
        }
        // The evidence is a signature like any other, with the id of the signup.
        assertThat(stored("select count(*) from groups.signature s where document_type_id = '" + id(a) + "' and id in ('"
                + r.path("signups").get(0).path("id").asString() + "', '" + r.path("signups").get(1).path("id").asString() + "')")).isEqualTo("2");

        // A retry, with the network cut in the middle, changes nothing.
        assertThat(ok(signUpWith(mother, id(a), text, items))).isEqualTo(r);
        assertThat(signaturesOf(a)).isEqualTo("2");
        assertThat(events(g, "signup-accepted.v1")).hasSize(2).allSatisfy(e -> assertThat(e).contains("\"priceCents\"").doesNotContain("Mayor"));

        JsonNode seen = family(mother, id(a));
        assertThat(seen.path("signUp").path("freePlaces").asInt()).isEqualTo(3);
        assertThat(seen.path("signUp").path("full").asBoolean()).isFalse();
        assertThat(memberOf(seen, f.stays()).path("signup").path("status").asString()).isEqualTo("accepted");
        JsonNode day = ok(calendar(mother, in(0), in(30), null)).path("activities").get(0);
        assertThat(day.path("members").get(0).path("signupStatus").asString()).isEqualTo("accepted");
        assertThat(day.path("members").get(0).path("authorization").asString()).isEqualTo("signed");
    }

    @Test
    void one_with_a_price_is_not_complete_until_it_is_paid() throws Exception {
        Group g = group(1);
        String mother = mother(g, 0);
        JsonNode a = outing(g, "\"priceCents\":2500");
        JsonNode s = only(ok(signUp(mother, id(a), g.families().get(0).stays())));
        assertThat(status(s)).isEqualTo("accepted");
        assertThat(s.path("complete").asBoolean()).isFalse();
        assertThat(events(g, "signup-accepted.v1").get(0).replace(" ", "")).contains("\"priceCents\":2500");
        JsonNode summary = signups(coordinator(g), id(a)).path("summary");
        assertThat(summary.path("incomplete").asInt()).isEqualTo(1);
        assertThat(summary.path("toSign").asInt()).as("It lacks the money, not the signature").isZero();
    }

    @Test
    void nobody_signs_up_twice_nor_with_an_id_that_is_taken() throws Exception {
        Group g = group(2);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        JsonNode a = outing(g, "");
        JsonNode s = only(ok(signUp(mother, id(a), f.moves())));
        HttpResponse<String> again = signUp(mother, id(a), f.moves());
        problem(again, 409, "already-signed-up");
        assertThat(read(again).path("memberId").asString()).isEqualTo(f.moves().toString());
        problem(signUpWith(mother, id(a), authorization(mother, id(a), f.stays()), List.of(item(id(s), f.stays()))), 409, "conflict");
        String other = mother(g, 1);
        problem(signUpWith(other, id(a), authorization(other, id(a), g.families().get(1).stays()),
                List.of(item(id(s), g.families().get(1).stays()))), 409, "conflict");
        // All or nothing: the sibling is not signed up either.
        problem(signUp(mother, id(a), f.stays(), f.moves()), 409, "already-signed-up");
        assertThat(mine(mother, id(a), f.stays()).isMissingNode()).isTrue();
        assertThat(signaturesOf(a)).isEqualTo("1");
    }

    @Test
    void if_the_signature_fails_nobody_is_signed_up() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        JsonNode a = outing(g, "");
        JsonNode text = authorization(mother, id(a), f.stays());
        problem(app("POST", FAMILY + "/" + id(a) + "/signups", mother, "{" + signature(text).replace(text.path("sha256").asString(), "0".repeat(64))
                + ",\"items\":[" + item(Ids.newId(), f.stays()) + "]}"), 400, "text-mismatch");
        // The place changes while it is read: what was read is no longer what is authorized.
        String moved = outing("Salida a la sierra", forSection(g.cubs()), dates(in(20), in(21)), "\"until\":\"" + in(10) + "\"")
                .replace(PLACE, "Otro lugar");
        ok(edit(coordinator(g), id(a), 2, moved));
        HttpResponse<String> old = signUpWith(mother, id(a), text, List.of(item(Ids.newId(), f.stays())));
        problem(old, 409, "text-version-outdated");
        assertThat(read(old).path("currentVersionId")).isEqualTo(authorization(mother, id(a), f.stays()).path("versionId"));
        // Another activity's text.
        JsonNode b = published(g, outing("Otra", forSection(g.cubs()), dates(in(25), in(25)), ""));
        problem(signUpWith(mother, id(a), authorization(mother, id(b), f.stays()), List.of(item(Ids.newId(), f.stays()))), 404, "not-found");
        assertThat(mine(mother, id(a), f.stays()).isMissingNode()).isTrue();
        assertThat(stored("select count(*) from activities.activity_signup where tenant_id = '" + g.id() + "'")).isEqualTo("0");
        assertThat(events(g, "signup-accepted.v1")).isEmpty();
    }

    @Test
    void past_the_last_day_of_the_groups_clock_the_server_refuses_it() throws Exception {
        ZoneId canary = ZoneId.of("Atlantic/Canary");
        Group g = group(1, today(canary).plusDays(40), canary);
        Family f = g.families().get(0);
        LocalDate until = today(canary).plusDays(3);
        JsonNode a = published(g, outing("Travesía", forAll(), dates(until.plusDays(4), until.plusDays(4)), "\"until\":\"" + until + "\",\"places\":1"));
        String mother = mother(g, 0);
        JsonNode text = authorization(mother, id(a), f.stays());
        // It is already tomorrow in Madrid, but not in the Canary Islands.
        goTo(until, canary, 23, 59);
        ok(signUpWith(mother, id(a), text, List.of(item(Ids.newId(), f.stays()))));
        goTo(until.plusDays(1), canary, 0, 0);
        HttpResponse<String> late = signUpWith(mother, id(a), text, List.of(item(Ids.newId(), f.moves())));
        problem(late, 409, "activity-signup-closed");
        assertThat(read(late).path("reason").asString()).isEqualTo("deadline-passed");
        problem(wait(mother, id(a), f.moves()), 409, "activity-signup-closed");
        goTo(until.plusDays(4), canary, 10, 0);
        assertThat(read(signUpWith(mother, id(a), text, List.of(item(Ids.newId(), f.moves())))).path("reason").asString()).isEqualTo("started");
    }

    @Test
    void only_who_can_sign_for_them_signs_them_up() throws Exception {
        Group g = group(2);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        JsonNode a = outing(g, "\"places\":1");
        JsonNode text = authorization(mother, id(a), f.stays());
        JsonNode s = only(ok(signUp(mother, id(a), f.moves())));
        withoutRight(g, 0, f.stays(), "sign");
        withoutRight(g, 0, f.moves(), "sign");
        HttpResponse<String> refused = signUpWith(mother, id(a), text, List.of(item(Ids.newId(), f.stays())));
        problem(refused, 403, "missing-right");
        assertThat(read(refused).path("right").asString()).isEqualTo("sign");
        problem(wait(mother, id(a), f.stays()), 403, "missing-right");
        problem(leave(mother, id(s)), 403, "missing-right");
        problem(authorizeWith(mother, id(s), Ids.newId(), text), 403, "missing-right");
        // She still sees how it goes.
        assertThat(status(mine(mother, id(a), f.moves()))).isEqualTo("accepted");
        assertThat(mine(mother, id(a), f.moves()).path("canCancel").asBoolean()).isFalse();
        // Another family's child, another section's, somebody from another group and nobody at all.
        String other = mother(g, 1);
        problem(signUpWith(other, id(a), text, List.of(item(Ids.newId(), f.stays()))), 404, "not-found");
        problem(wait(other, id(a), f.stays()), 404, "not-found");
        problem(leave(other, id(s)), 404, "not-found");
        problem(authorizeWith(other, id(s), Ids.newId(), text), 404, "not-found");
        UUID cub = g.families().get(1).stays();
        JsonNode troop = published(g, outing("De la tropa", forSection(g.troop()), dates(in(20), in(20)), ""));
        problem(signUpWith(other, id(troop), text, List.of(item(Ids.newId(), cub))), 404, "not-found");
        Group h = group(1);
        String outsider = mother(h, 0);
        problem(signUpWith(outsider, id(a), text, List.of(item(Ids.newId(), h.families().get(0).stays()))), 404, "not-found");
        problem(wait(outsider, id(a), h.families().get(0).stays()), 404, "not-found");
        problem(leave(outsider, id(s)), 404, "not-found");
        problem(authorizeWith(outsider, id(s), Ids.newId(), text), 404, "not-found");
        assertThat(app("POST", FAMILY + "/" + id(a) + "/signups", null, "{}").statusCode()).isEqualTo(401);
        assertThat(app("POST", FAMILY + "/" + id(a) + "/waitlist", null, "{}").statusCode()).isEqualTo(401);
        assertThat(app("POST", SIGNUPS + "/" + id(s) + "/authorization", null, "{}").statusCode()).isEqualTo(401);
        assertThat(app("POST", SIGNUPS + "/" + id(s) + "/cancel", null, null).statusCode()).isEqualTo(401);
    }

    @Test
    void whoever_turned_18_is_signed_up_on_their_behalf() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        adult(g, f.stays());
        String mother = mother(g, 0);
        JsonNode a = outing(g, "");
        assertThat(authorization(mother, id(a), f.stays()).path("wording").asString()).isEqualTo("on-behalf");
        // One text is not for both: the minor's is another.
        problem(signUp(mother, id(a), f.stays(), f.moves()), 400, "text-mismatch");
        assertThat(signaturesOf(a)).isEqualTo("0");
        ok(signUp(mother, id(a), f.stays()));
        ok(signUp(mother, id(a), f.moves()));
        assertThat(stored("select string_agg(capacity, ',' order by capacity) from groups.signature where document_type_id = '" + id(a) + "'"))
                .isEqualTo("guardian,on-behalf");
    }

    @Test
    void what_is_sent_wrong_is_refused() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        JsonNode a = outing(g, "");
        JsonNode text = authorization(mother, id(a), f.stays());
        for (String items : List.of("", item(Ids.newId(), f.stays()) + "," + item(Ids.newId(), f.stays()), "null")) {
            problem(app("POST", FAMILY + "/" + id(a) + "/signups", mother, "{" + signature(text) + ",\"items\":[" + items + "]}"), 400, "invalid-request");
        }
        problem(app("POST", FAMILY + "/" + id(a) + "/signups", mother, "{\"items\":[" + item(Ids.newId(), f.stays()) + "]}"), 400, "invalid-request");
        problem(app("POST", FAMILY + "/" + id(a) + "/waitlist", mother, "{\"memberId\":\"" + f.stays() + "\"}"), 400, "invalid-request");
        // One that takes no sign-ups.
        JsonNode party = published(g, "\"type\":\"general\",\"title\":\"Fiesta\"," + forAll() + "," + dates(in(9), in(9)));
        problem(signUpWith(mother, id(party), text, List.of(item(Ids.newId(), f.stays()))), 404, "not-found");
        problem(wait(mother, id(party), f.stays()), 404, "not-found");
        problem(onTheSpot(session(g.cubsCoordinator(), g.id()), id(party), f.stays()), 404, "not-found");
    }

    // --- Places and the waiting list ---------------------------------------------------------------------------

    @Test
    void of_two_families_at_once_for_the_last_place_one_gets_in_and_the_other_can_wait() throws Exception {
        Group g = group(4);
        JsonNode a = outing(g, "\"places\":1");
        List<String> tokens = new ArrayList<>();
        List<JsonNode> texts = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            tokens.add(mother(g, i));
            texts.add(authorization(tokens.get(i), id(a), g.families().get(i).stays()));
        }
        List<CompletableFuture<HttpResponse<String>>> at = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            int n = i;
            at.add(CompletableFuture.supplyAsync(() -> {
                try {
                    return signUpWith(tokens.get(n), id(a), texts.get(n), List.of(item(Ids.newId(), g.families().get(n).stays())));
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }));
        }
        List<HttpResponse<String>> all = at.stream().map(CompletableFuture::join).toList();
        assertThat(all.stream().filter(r -> r.statusCode() == 200)).hasSize(1);
        assertThat(signaturesOf(a)).isEqualTo("1");
        for (int i = 0; i < 4; i++) {
            if (all.get(i).statusCode() != 200) {
                problem(all.get(i), 409, "activity-full");
                assertThat(read(all.get(i)).path("waitlist").asBoolean()).isTrue();
                assertThat(read(all.get(i)).path("freePlaces").asInt()).isZero();
                assertThat(status(ok(wait(tokens.get(i), id(a), g.families().get(i).stays())))).isEqualTo("waiting");
            }
        }
        JsonNode summary = signups(coordinator(g), id(a)).path("summary");
        assertThat(summary.path("accepted").asInt()).isEqualTo(1);
        assertThat(summary.path("waiting").asInt()).isEqualTo(3);
        assertThat(summary.path("freePlaces").asInt()).isZero();
    }

    @Test
    void there_is_no_waiting_list_while_there_are_places() throws Exception {
        Group g = group(2);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        JsonNode a = outing(g, "\"places\":1");
        problem(wait(mother, id(a), f.stays()), 409, "activity-not-full");
        // Two siblings do not fit: neither gets in, and they are told how many would.
        HttpResponse<String> both = signUp(mother, id(a), f.stays(), f.moves());
        problem(both, 409, "activity-full");
        assertThat(read(both).path("freePlaces").asInt()).isEqualTo(1);
        ok(signUp(mother, id(a), f.stays()));
        UUID wait = Ids.newId();
        JsonNode waiting = ok(app("POST", FAMILY + "/" + id(a) + "/waitlist", mother, item(wait, f.moves())));
        assertThat(waiting.path("authorization").isMissingNode()).as("Nothing is signed yet").isTrue();
        assertThat(ok(app("POST", FAMILY + "/" + id(a) + "/waitlist", mother, item(wait, f.moves())))).isEqualTo(waiting);
        problem(wait(mother, id(a), f.moves()), 409, "already-signed-up");
        assertThat(signaturesOf(a)).isEqualTo("1");
        assertThat(family(mother, id(a)).path("signUp").path("full").asBoolean()).isTrue();
    }

    @Test
    void by_order_of_arrival_a_free_place_is_offered_to_the_next_and_if_nobody_accepts_to_the_one_after() throws Exception {
        Group g = group(3);
        JsonNode a = outing(g, "\"places\":1,\"offerHours\":24");
        List<String> t = List.of(mother(g, 0), mother(g, 1), mother(g, 2));
        List<UUID> m = g.families().stream().map(Family::stays).toList();
        JsonNode first = only(ok(signUp(t.get(0), id(a), m.get(0))));
        ok(wait(t.get(1), id(a), m.get(1)));
        later(Duration.ofSeconds(1));
        ok(wait(t.get(2), id(a), m.get(2)));

        assertThat(status(ok(leave(t.get(0), id(first))))).isEqualTo("cancelled");
        JsonNode offered = mine(t.get(1), id(a), m.get(1));
        assertThat(status(offered)).isEqualTo("place-offered");
        assertThat(offered.path("authorization").asString()).isEqualTo("to-sign");
        assertThat(Instant.parse(offered.path("offeredUntil").asString())).isCloseTo(clock.instant().plus(Duration.ofHours(24)),
                within(5, ChronoUnit.SECONDS));
        assertThat(status(mine(t.get(2), id(a), m.get(2)))).isEqualTo("waiting");
        // The offered place is not free for anybody else.
        problem(signUp(t.get(0), id(a), m.get(0)), 409, "activity-full");

        later(Duration.ofHours(24));
        problem(authorize(t.get(1), id(a), offered), 409, "activity-offer-expired");
        assertThat(offers.expire()).isPositive();
        assertThat(status(mine(t.get(1), id(a), m.get(1)))).isEqualTo("expired");
        JsonNode next = mine(t.get(2), id(a), m.get(2));
        assertThat(status(next)).isEqualTo("place-offered");
        problem(authorize(t.get(1), id(a), offered), 409, "activity-signup-not-open");
        // Whoever missed it can wait again.
        assertThat(status(ok(wait(t.get(1), id(a), m.get(1))))).isEqualTo("waiting");

        UUID signature = Ids.newId();
        JsonNode text = authorization(t.get(2), id(a), m.get(2));
        JsonNode accepted = ok(authorizeWith(t.get(2), id(next), signature, text));
        assertThat(status(accepted)).isEqualTo("accepted");
        assertThat(accepted.path("authorization").asString()).isEqualTo("signed");
        assertThat(accepted.path("offeredUntil").isMissingNode()).isTrue();
        assertThat(ok(authorizeWith(t.get(2), id(next), signature, text))).isEqualTo(accepted);
        assertThat(events(g, "signup-accepted.v1")).hasSize(2);
        assertThat(stored("select string_agg(to_status, ',' order by id) from activities.activity_signup_transition where signup_id = '"
                + id(next) + "'")).isEqualTo("waiting,place-offered,accepted");
    }

    @Test
    void a_family_can_refuse_the_offered_place_and_it_goes_to_the_next() throws Exception {
        Group g = group(3);
        JsonNode a = outing(g, "\"places\":1");
        List<String> t = List.of(mother(g, 0), mother(g, 1), mother(g, 2));
        List<UUID> m = g.families().stream().map(Family::stays).toList();
        JsonNode first = only(ok(signUp(t.get(0), id(a), m.get(0))));
        JsonNode second = ok(wait(t.get(1), id(a), m.get(1)));
        later(Duration.ofSeconds(1));
        ok(wait(t.get(2), id(a), m.get(2)));
        ok(leave(t.get(0), id(first)));
        assertThat(status(ok(leave(t.get(1), id(second))))).isEqualTo("cancelled");
        assertThat(status(mine(t.get(2), id(a), m.get(2)))).isEqualTo("place-offered");
        // Neither the one who only waited nor the one who refused had been signed up.
        assertThat(events(g, "signup-cancelled.v1")).hasSize(1);
    }

    @Test
    void when_the_coordination_chooses_a_free_place_waits_for_it() throws Exception {
        Group g = group(4);
        JsonNode a = outing(g, "\"places\":1,\"waitlist\":\"coordination\"");
        List<String> t = List.of(mother(g, 0), mother(g, 1), mother(g, 2), mother(g, 3));
        List<UUID> m = g.families().stream().map(Family::stays).toList();
        JsonNode first = only(ok(signUp(t.get(0), id(a), m.get(0))));
        JsonNode second = ok(wait(t.get(1), id(a), m.get(1)));
        JsonNode third = ok(wait(t.get(2), id(a), m.get(2)));
        String cubs = session(g.cubsCoordinator(), g.id());
        problem(offer(cubs, id(a), id(third)), 409, "activity-full");
        ok(leave(t.get(0), id(first)));
        assertThat(status(mine(t.get(1), id(a), m.get(1)))).isEqualTo("waiting");
        // The place is free, but there are people waiting for it.
        HttpResponse<String> direct = signUp(t.get(3), id(a), m.get(3));
        problem(direct, 409, "activity-full");
        assertThat(status(ok(wait(t.get(3), id(a), m.get(3))))).isEqualTo("waiting");

        for (String who : List.of(session(g.secretary(), g.id()), session(g.troopCoordinator(), g.id()))) {
            assertThat(offer(who, id(a), id(third)).statusCode()).isIn(403, 404);
        }
        JsonNode offered = ok(offer(cubs, id(a), id(third)));
        assertThat(status(offered)).isEqualTo("place-offered");
        assertThat(ok(offer(cubs, id(a), id(third)))).isEqualTo(offered);
        problem(offer(cubs, id(a), id(second)), 409, "activity-full");
        ok(authorize(t.get(2), id(a), mine(t.get(2), id(a), m.get(2))));
        HttpResponse<String> accepted = offer(cubs, id(a), id(third));
        problem(accepted, 409, "activity-signup-not-open");
        assertThat(read(accepted).path("signupStatus").asString()).isEqualTo("accepted");
        // One of another activity, of another group and without a session.
        JsonNode b = published(g, outing("Otra", forSection(g.cubs()), dates(in(25), in(25)), ""));
        problem(offer(cubs, id(b), id(second)), 404, "not-found");
        problem(offer(coordinator(group(1)), id(a), id(second)), 404, "not-found");
        assertThat(offer(null, id(a), id(second)).statusCode()).isEqualTo(401);
        problem(offer(t.get(0), id(a), id(second)), 403, "forbidden");
    }

    @Test
    void an_offer_outlives_the_last_day_to_sign_up_but_never_the_start() throws Exception {
        Group g = group(2);
        JsonNode a = outing(g, "\"places\":1,\"offerHours\":168");
        String one = mother(g, 0);
        String two = mother(g, 1);
        UUID waits = g.families().get(1).stays();
        JsonNode first = only(ok(signUp(one, id(a), g.families().get(0).stays())));
        ok(wait(two, id(a), waits));
        goTo(in(19), MADRID, 20, 0);
        ok(leave(one, id(first)));
        JsonNode offered = mine(two, id(a), waits);
        LocalDate start = in(1);
        assertThat(Instant.parse(offered.path("offeredUntil").asString())).isEqualTo(start.atTime(10, 0).atZone(MADRID).toInstant());
        assertThat(status(ok(authorize(two, id(a), offered)))).isEqualTo("accepted");
        // Once it has started, it is no longer cancelled from here.
        goTo(start, MADRID, 10, 0);
        problem(leave(two, id(offered)), 409, "activity-signup-closed");
        assertThat(mine(two, id(a), waits).path("canCancel").asBoolean()).isFalse();
    }

    @Test
    void the_places_can_change_later() throws Exception {
        Group g = group(3);
        String coordinator = coordinator(g);
        JsonNode a = outing(g, "\"places\":2");
        List<String> t = List.of(mother(g, 0), mother(g, 1), mother(g, 2));
        ok(signUp(t.get(0), id(a), g.families().get(0).stays(), g.families().get(0).moves()));
        ok(wait(t.get(1), id(a), g.families().get(1).stays()));
        later(Duration.ofSeconds(1));
        ok(wait(t.get(2), id(a), g.families().get(2).stays()));
        String same = outing("Salida a la sierra", forSection(g.cubs()), dates(in(20), in(21)), "\"until\":\"" + in(10) + "\"%s");
        HttpResponse<String> fewer = edit(coordinator, id(a), 2, same.formatted(",\"places\":1"));
        problem(fewer, 409, "activity-places-taken");
        assertThat(read(fewer).path("taken").asInt()).isEqualTo(2);
        ok(edit(coordinator, id(a), 2, same.formatted(",\"places\":3")));
        assertThat(status(mine(t.get(1), id(a), g.families().get(1).stays()))).isEqualTo("place-offered");
        assertThat(status(mine(t.get(2), id(a), g.families().get(2).stays()))).isEqualTo("waiting");
        // Without a limit, there is a place for everyone.
        ok(edit(coordinator, id(a), 3, same.formatted("")));
        assertThat(status(mine(t.get(2), id(a), g.families().get(2).stays()))).isEqualTo("place-offered");
        assertThat(family(t.get(2), id(a)).path("signUp").path("full").asBoolean()).isFalse();
    }

    // --- On the spot -------------------------------------------------------------------------------------------

    @Test
    void a_scouter_signs_one_of_theirs_up_and_it_counts_once_the_family_signs() throws Exception {
        Group g = group(2);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        String cubs = session(g.cubsCoordinator(), g.id());
        JsonNode a = published(g, outing("Salida del sábado", forAll(), dates(in(3), in(3)), "\"until\":\"" + in(1) + "\",\"places\":2"));
        goTo(in(3), MADRID, 9, 30);
        UUID spot = Ids.newId();
        JsonNode pending = ok(submit("POST", KRAAL + "/" + id(a) + "/signups", cubs, item(spot, f.stays())));
        assertThat(status(pending)).isEqualTo("authorization-pending");
        assertThat(pending.path("origin").asString()).isEqualTo("kraal");
        assertThat(ok(submit("POST", KRAAL + "/" + id(a) + "/signups", cubs, item(spot, f.stays())))).isEqualTo(pending);
        problem(submit("POST", KRAAL + "/" + id(a) + "/signups", cubs, item(spot, f.moves())), 409, "conflict");
        problem(onTheSpot(cubs, id(a), f.stays()), 409, "already-signed-up");
        assertThat(events(g, "signup-accepted.v1")).isEmpty();
        JsonNode summary = signups(cubs, id(a)).path("summary");
        assertThat(summary.path("accepted").asInt()).isZero();
        assertThat(summary.path("authorizationPending").asInt()).isEqualTo(1);
        assertThat(summary.path("toSign").asInt()).isEqualTo(1);
        assertThat(summary.path("freePlaces").asInt()).isEqualTo(1);

        // It started, and the family signs from home.
        goTo(today(MADRID), MADRID, 11, 0);
        JsonNode mine = mine(mother, id(a), f.stays());
        assertThat(mine.path("authorization").asString()).isEqualTo("to-sign");
        assertThat(inCalendar(mother, a, f.stays()).path("authorization").asString()).isEqualTo("to-sign");
        assertThat(status(ok(authorize(mother, id(a), mine)))).isEqualTo("accepted");
        assertThat(events(g, "signup-accepted.v1")).hasSize(1);

        // For the other one, the family says no: the place is free again.
        ok(onTheSpot(cubs, id(a), f.moves()));
        problem(onTheSpot(cubs, id(a), g.families().get(1).stays()), 409, "activity-full");
        assertThat(status(ok(leave(mother, id(mine(mother, id(a), f.moves())))))).isEqualTo("declined");
        ok(onTheSpot(cubs, id(a), g.families().get(1).stays()));
        goTo(today(MADRID), MADRID, 18, 0);
        problem(onTheSpot(cubs, id(a), f.moves()), 409, "activity-finished");
        String other = mother(g, 1);
        problem(authorize(other, id(a), mine(other, id(a), g.families().get(1).stays())), 409, "activity-signup-closed");
    }

    @Test
    void only_a_scouter_of_their_section_signs_them_up_on_the_spot() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        toSection(g, f.moves(), g.troop());
        JsonNode a = published(g, outing("Salida", forAll(), dates(in(3), in(3)), ""));
        JsonNode ofTheCubs = published(g, outing("De la manada", forSection(g.cubs()), dates(in(4), in(4)), ""));
        String troop = session(g.troopCoordinator(), g.id());
        problem(onTheSpot(troop, id(a), f.stays()), 404, "not-found");
        ok(onTheSpot(troop, id(a), f.moves()));
        problem(onTheSpot(troop, id(ofTheCubs), f.moves()), 404, "not-found");
        problem(onTheSpot(session(g.cubsCoordinator(), g.id()), id(ofTheCubs), f.moves()), 404, "not-found");
        problem(onTheSpot(session(g.secretary(), g.id()), id(a), f.stays()), 403, "forbidden");
        problem(onTheSpot(mother(g, 0), id(a), f.stays()), 403, "forbidden");
        problem(onTheSpot(coordinator(group(1)), id(a), f.stays()), 404, "not-found");
        assertThat(onTheSpot(null, id(a), f.stays()).statusCode()).isEqualTo(401);
        JsonNode draft = ok(prepare(coordinator(g), outing("Borrador", forAll(), dates(in(3), in(3)), "")));
        problem(onTheSpot(session(g.cubsCoordinator(), g.id()), id(draft), f.stays()), 404, "not-found");
    }

    @Test
    void a_scouter_chooses_among_theirs_who_are_not_in_it_yet() throws Exception {
        Group g = group(3);
        UUID signed = g.families().get(0).stays();
        UUID waits = g.families().get(1).stays();
        UUID left = g.families().get(2).stays();
        UUID scout = g.families().get(0).moves();
        toSection(g, scout, g.troop());
        JsonNode a = published(g, outing("Salida", forAll(), dates(in(3), in(3)), "\"places\":2"));
        String cubs = session(g.cubsCoordinator(), g.id());
        assertThat(candidates(cubs, id(a))).contains(signed, waits, left).doesNotContain(scout);
        ok(signUp(mother(g, 0), id(a), signed));
        JsonNode over = only(ok(signUp(mother(g, 2), id(a), left)));
        ok(wait(mother(g, 1), id(a), waits));
        assertThat(candidates(cubs, id(a))).doesNotContain(signed, waits, left);
        ok(leave(mother(g, 2), id(over)));
        assertThat(candidates(cubs, id(a))).as("Whoever left can go after all").contains(left);

        JsonNode first = ok(get(KRAAL + "/" + id(a) + "/signup-candidates", cubs)).path("members").get(0);
        assertThat(first.propertyNames()).containsExactlyInAnyOrder("id", "name", "surnames", "section");
        assertThat(first.path("section").path("name").asString()).isEqualTo("Manada");
        assertThat(candidates(session(g.troopCoordinator(), g.id()), id(a))).containsExactly(scout);
        // Whoever signs nobody up has nobody to choose, though they see them all.
        assertThat(candidates(session(g.secretary(), g.id()), id(a))).isEmpty();
        assertThat(candidates(coordinator(g), id(a))).isEmpty();
        // Of one for the cubs, the troop's scouter sees nothing.
        JsonNode ofTheCubs = published(g, outing("De la manada", forSection(g.cubs()), dates(in(4), in(4)), ""));
        problem(get(KRAAL + "/" + id(ofTheCubs) + "/signup-candidates", session(g.troopCoordinator(), g.id())), 404, "not-found");

        problem(get(KRAAL + "/" + id(a) + "/signup-candidates", mother(g, 0)), 403, "forbidden");
        problem(get(KRAAL + "/" + id(a) + "/signup-candidates", coordinator(group(1))), 404, "not-found");
        assertThat(get(KRAAL + "/" + id(a) + "/signup-candidates", null).statusCode()).isEqualTo(401);

        goTo(in(3), MADRID, 18, 0);
        assertThat(candidates(session(g.cubsCoordinator(), g.id()), id(a))).as("It is over").isEmpty();
    }

    private List<UUID> candidates(String token, UUID activity) throws Exception {
        List<UUID> r = new ArrayList<>();
        ok(get(KRAAL + "/" + activity + "/signup-candidates", token)).path("members").forEach(m -> r.add(id(m)));
        return r;
    }

    private JsonNode inCalendar(String token, JsonNode activity, UUID member) throws Exception {
        for (JsonNode a : ok(calendar(token, in(-1), in(30), null)).path("activities")) {
            if (a.path("id").equals(activity.path("id"))) {
                return memberOf(a, member);
            }
        }
        throw new AssertionError("Not in the calendar");
    }

    // --- What changes afterwards -------------------------------------------------------------------------------

    @Test
    void if_what_was_authorized_changes_it_is_signed_again_and_the_place_is_kept() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        String coordinator = coordinator(g);
        JsonNode a = outing(g, "\"places\":3");
        JsonNode s = only(ok(signUp(mother, id(a), f.stays())));
        String fields = outing("%s", forSection(g.cubs()), dates(in(20), in(21)), "\"until\":\"" + in(10) + "\",\"places\":3");
        ok(edit(coordinator, id(a), 2, fields.formatted("Otro título")));
        assertThat(mine(mother, id(a), f.stays()).path("authorization").asString()).isEqualTo("signed");
        problem(authorizeWith(mother, id(s), Ids.newId(), authorization(mother, id(a), f.stays())), 409, "activity-signup-not-open");
        // Before saving, it says how many signatures would stop counting: none for the title, that one for the place.
        assertThat(ok(preview(coordinator, id(a), "Un tercer título", dates(in(20), in(21)), PLACE)).path("signaturesToRepeat").asInt()).isZero();
        JsonNode unsaved = ok(preview(coordinator, id(a), "Otro título", dates(in(20), in(21)), " Otro lugar "));
        assertThat(unsaved.path("signaturesToRepeat").asInt()).isEqualTo(1);
        assertThat(mine(mother, id(a), f.stays()).path("authorization").asString()).as("It saves nothing").isEqualTo("signed");
        ok(edit(coordinator, id(a), 3, fields.formatted("Otro título").replace(PLACE, "Otro lugar")));
        assertThat(ok(get(KRAAL + "/" + id(a) + "/authorization", coordinator)).path("texts")).isEqualTo(unsaved.path("texts"));
        assertThat(ok(preview(coordinator, id(a), "Otro título", dates(in(20), in(21)), "Un tercer lugar")).path("signaturesToRepeat").asInt())
                .as("It already has to be signed again").isZero();
        JsonNode again = mine(mother, id(a), f.stays());
        assertThat(status(again)).isEqualTo("accepted");
        assertThat(again.path("authorization").asString()).isEqualTo("to-sign-again");
        assertThat(again.path("complete").asBoolean()).isFalse();
        assertThat(inCalendar(mother, a, f.stays()).path("authorization").asString()).isEqualTo("to-sign-again");
        JsonNode summary = signups(coordinator, id(a)).path("summary");
        assertThat(summary.path("incomplete").asInt()).isEqualTo(1);
        assertThat(summary.path("toSign").asInt()).isEqualTo(1);
        // Also after the last day to sign up.
        goTo(in(15), MADRID);
        JsonNode signed = ok(authorize(mother, id(a), again));
        assertThat(signed.path("authorization").asString()).isEqualTo("signed");
        assertThat(signed.path("complete").asBoolean()).isTrue();
        assertThat(events(g, "signup-accepted.v1")).as("They were already going").hasSize(1);
        assertThat(signaturesOf(a)).isEqualTo("2");
    }

    @Test
    void cancelling_frees_the_place_and_says_so_to_whoever_charges() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        JsonNode a = outing(g, "\"places\":1,\"priceCents\":1000");
        JsonNode s = only(ok(signUp(mother, id(a), f.stays())));
        JsonNode cancelled = ok(leave(mother, id(s)));
        assertThat(cancelled.path("canCancel").asBoolean()).isFalse();
        assertThat(cancelled.path("authorization").isMissingNode()).isTrue();
        assertThat(ok(leave(mother, id(s)))).isEqualTo(cancelled);
        assertThat(events(g, "signup-cancelled.v1")).hasSize(1).allSatisfy(e -> assertThat(e).contains(id(s).toString()).contains("\"family\""));
        assertThat(family(mother, id(a)).path("signUp").path("freePlaces").asInt()).isEqualTo(1);
        // And back again, with another signature.
        ok(signUp(mother, id(a), f.stays()));
        assertThat(status(mine(mother, id(a), f.stays()))).isEqualTo("accepted");
        problem(authorizeWith(mother, id(s), Ids.newId(), authorization(mother, id(a), f.stays())), 409, "activity-signup-not-open");
    }

    @Test
    void if_the_group_cancels_the_activity_nobody_is_signed_up() throws Exception {
        Group g = group(2);
        String mother = mother(g, 0);
        String other = mother(g, 1);
        JsonNode a = outing(g, "\"places\":1");
        JsonNode s = only(ok(signUp(mother, id(a), g.families().get(0).stays())));
        JsonNode w = ok(wait(other, id(a), g.families().get(1).stays()));
        ok(cancel(coordinator(g), id(a)));
        assertThat(status(mine(mother, id(a), g.families().get(0).stays()))).isEqualTo("cancelled");
        assertThat(status(mine(other, id(a), g.families().get(1).stays()))).as("Nothing is offered").isEqualTo("cancelled");
        assertThat(events(g, "signup-cancelled.v1")).hasSize(1).allSatisfy(e -> assertThat(e).contains("activity-cancelled"));
        JsonNode text = authorization(mother, id(a), g.families().get(0).stays());
        problem(signUpWith(mother, id(a), text, List.of(item(Ids.newId(), g.families().get(0).stays()))), 409, "activity-cancelled");
        problem(wait(mother, id(a), g.families().get(0).stays()), 409, "activity-cancelled");
        problem(authorizeWith(mother, id(s), Ids.newId(), text), 409, "activity-signup-not-open");
        assertThat(status(ok(leave(other, id(w))))).isEqualTo("cancelled");
        problem(onTheSpot(session(g.cubsCoordinator(), g.id()), id(a), g.families().get(0).stays()), 409, "activity-cancelled");
    }

    @Test
    void whoever_leaves_the_group_leaves_its_activities_and_their_place_to_the_next() throws Exception {
        Group g = group(2);
        String mother = mother(g, 0);
        String other = mother(g, 1);
        UUID leaves = g.families().get(0).stays();
        JsonNode a = outing(g, "\"places\":1");
        ok(signUp(mother, id(a), leaves));
        ok(wait(other, id(a), g.families().get(1).stays()));
        ok(submit("POST", "/v1/kraal/members/" + leaves + "/withdrawal", session(g.secretary(), g.id()),
                "{\"id\":\"" + Ids.newId() + "\",\"lastDay\":\"" + today(MADRID).minusDays(1) + "\"}"));
        events();
        assertThat(stored("select status from activities.activity_signup where member_id = '" + leaves + "'")).isEqualTo("cancelled");
        assertThat(events(g, "signup-cancelled.v1")).hasSize(1).allSatisfy(e -> assertThat(e).contains("member-withdrawn"));
        assertThat(status(mine(other, id(a), g.families().get(1).stays()))).isEqualTo("place-offered");
    }

    @Test
    void whoever_changes_section_goes_on_seeing_what_they_signed_up_for() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        JsonNode a = outing(g, "");
        JsonNode s = only(ok(signUp(mother, id(a), f.moves())));
        toSection(g, f.moves(), g.troop());
        toSection(g, f.stays(), g.troop());
        assertThat(titles(ok(calendar(mother, in(0), in(30), null)))).containsExactly("Salida a la sierra");
        JsonNode seen = family(mother, id(a));
        assertThat(memberOf(seen, f.moves()).path("called").asBoolean()).isTrue();
        assertThat(memberOf(seen, f.stays()).path("called").asBoolean()).isFalse();
        // And answers for it: what was authorized changes, and they sign again.
        ok(edit(coordinator(g), id(a), 2, outing("Salida a la sierra", forSection(g.cubs()), dates(in(20), in(21)),
                "\"until\":\"" + in(10) + "\"").replace(PLACE, "Otro lugar")));
        assertThat(ok(authorize(mother, id(a), mine(mother, id(a), f.moves()))).path("authorization").asString()).isEqualTo("signed");
        ok(leave(mother, id(s)));
        problem(app("GET", FAMILY + "/" + id(a), mother, null), 404, "not-found");
    }

    // --- The kraal ---------------------------------------------------------------------------------------------

    @Test
    void the_kraal_sees_first_who_lacks_something_and_only_its_members() throws Exception {
        Group g = group(4);
        List<String> t = List.of(mother(g, 0), mother(g, 1), mother(g, 2), mother(g, 3));
        List<UUID> m = g.families().stream().map(Family::stays).toList();
        UUID scout = g.families().get(3).moves();
        toSection(g, scout, g.troop());
        JsonNode a = published(g, outing("De todo el grupo", forAll(), dates(in(20), in(21)), "\"places\":4"));
        ok(signUp(t.get(0), id(a), m.get(0)));
        ok(signUp(t.get(3), id(a), scout));
        JsonNode left = only(ok(signUp(t.get(0), id(a), g.families().get(0).moves())));
        ok(leave(t.get(0), id(left)));
        String cubs = session(g.cubsCoordinator(), g.id());
        ok(onTheSpot(cubs, id(a), m.get(2)));
        ok(signUp(t.get(3), id(a), m.get(3)));
        ok(wait(t.get(1), id(a), m.get(1)));

        sendHealth(t.get(3), m.get(3));

        JsonNode list = signups(coordinator(g), id(a));
        List<String> states = new ArrayList<>();
        list.path("signups").forEach(s -> states.add(status(s)));
        assertThat(states).containsExactly("authorization-pending", "accepted", "accepted", "accepted", "waiting", "cancelled");
        JsonNode first = list.path("signups").get(0);
        assertThat(first.path("member").path("id").asString()).isEqualTo(m.get(2).toString());
        assertThat(first.path("member").path("name").asString()).isEqualTo("Peque 2");
        assertThat(first.path("section").path("name").asString()).isEqualTo("Manada");
        assertThat(first.path("healthRecord").asString()).isEqualTo("missing");
        list.path("signups").forEach(s -> assertThat(s.path("healthRecord").asString())
                .isEqualTo(s.path("member").path("id").asString().equals(m.get(3).toString()) ? "filled" : "missing"));
        assertThat(list.toString()).doesNotContain("versionId").doesNotContain("sha256").doesNotContain("Alergia").doesNotContain("Jarabe");

        // The troop's coordination, only its own; the counts are the activity's.
        JsonNode troop = signups(session(g.troopCoordinator(), g.id()), id(a));
        assertThat(troop.path("signups")).hasSize(1);
        assertThat(troop.path("signups").get(0).path("member").path("id").asString()).isEqualTo(scout.toString());
        assertThat(troop.path("summary")).isEqualTo(list.path("summary"));
        // The secretary sees them all, and nothing about their health.
        JsonNode secretary = signups(session(g.secretary(), g.id()), id(a));
        assertThat(secretary.path("signups")).hasSize(6);
        assertThat(secretary.toString()).doesNotContain("healthRecord");
        // The list of activities carries the same counts.
        JsonNode row = ok(get(KRAAL + "?from=" + in(0) + "&to=" + in(30), cubs)).path("activities").get(0);
        assertThat(row.path("signups")).isEqualTo(list.path("summary"));

        problem(get(KRAAL + "/" + id(a) + "/signups", t.get(0)), 403, "forbidden");
        problem(get(KRAAL + "/" + id(a) + "/signups", coordinator(group(1))), 404, "not-found");
        assertThat(get(KRAAL + "/" + id(a) + "/signups", null).statusCode()).isEqualTo(401);
    }
}
