package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Relations;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.SyntheticGroupTest;
import app.mikraal.app.testing.SyntheticGroups;
import app.mikraal.app.testing.SyntheticGroups.Adult;
import app.mikraal.app.testing.SyntheticGroups.Family;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.app.testing.TestSetup;
import app.mikraal.groups.api.RoundTurnover;
import app.mikraal.platform.clock.AdjustableClock;
import app.mikraal.platform.id.Ids;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/**
 * Package 10, third part: the turnover to the new round, withdrawals, reminders and the longer deadline, on made-up
 * groups whose new round starts in ten days (the clock moves, never past the seeded groups' own dates).
 */
class RoundTurnoverAndWithdrawalTest extends SyntheticGroupTest {

    static final UUID TEO = SeedData.person("brezo", "teo");
    static final UUID ICO = SeedData.person("drago", "ico");

    @Autowired
    RoundTurnover turnover;
    @Autowired
    TestSetup.RecordingEmail email;
    @Autowired
    app.mikraal.activities.api.NotificationQueue queue;

    final List<Group> created = new ArrayList<>();

    @AfterEach
    void forget() throws Exception {
        ((AdjustableClock) clock).reset();
        SyntheticGroups.remove(created);
    }

    /** A group with its renewal open and its new round starting in ten days. */
    Group group(int families, ZoneId zone) throws Exception {
        Group g = planned(families, zone);
        openRenewal(g);
        return g;
    }

    Group group(int families) throws Exception {
        return group(families, MADRID);
    }

    Group planned(int families, ZoneId zone) throws Exception {
        Group g = SyntheticGroups.create(permissions, 1, families, today(zone).plusDays(10), zone).get(0);
        created.add(g);
        return g;
    }

    String family(Group g, int i) throws Exception {
        return session(g.families().get(i).mother(), g.id());
    }

    HttpResponse<String> withdraw(String token, UUID member, UUID id, LocalDate lastDay) throws Exception {
        return submit("POST", "/v1/kraal/members/" + member + "/withdrawal", token,
                "{\"id\":\"" + id + "\",\"lastDay\":\"" + lastDay + "\"}");
    }

    JsonNode tracking(Group g, Adult who, String filter) throws Exception {
        return ok(get("/v1/kraal/rounds/" + g.planned() + "/tracking" + filter, session(who, g.id())));
    }

    static JsonNode tracked(JsonNode tracking, UUID member) {
        for (JsonNode s : tracking.path("sections")) {
            for (JsonNode m : s.path("members")) {
                if (m.path("id").asString().equals(member.toString())) {
                    return m;
                }
            }
        }
        return null;
    }

    HttpResponse<String> remind(Group g, Adult who, String body) throws Exception {
        return submit("POST", "/v1/kraal/rounds/" + g.planned() + "/remind", session(who, g.id()), body);
    }

    /** The reminders that left. Package 11: the queue takes them out a few minutes later and never at night. */
    List<app.mikraal.platform.email.EmailChannel.Email> reminders(Family f) {
        while (dispatcher.dispatch() > 0) {
            // Until none is left.
        }
        ((AdjustableClock) clock).set(clock.instant().plus(java.time.Duration.ofMinutes(4)));
        while (queue.deliver() > 0) {
            // Until nothing is due.
        }
        return email.to(f.mother().email()).stream().filter(e -> e.subject().contains("sigue abierta")).toList();
    }

    HttpResponse<String> extend(Group g, Adult who, Object day) throws Exception {
        return submit("PUT", "/v1/kraal/rounds/" + g.planned() + "/renewal-deadline", session(who, g.id()),
                "{\"renewalDeadline\":\"" + day + "\"}");
    }

    int opens(Adult who, Group g, UUID member, String what) throws Exception {
        return get("/v1/kraal/members/" + member + what, session(who, g.id())).statusCode();
    }

    /** The current section of the member by their memberships, now. */
    String currentSection(Group g, UUID member) throws Exception {
        return sql(g.id(), "select section_id from groups.membership where person_id = '" + member + "' and valid_from <= '"
                + clock.instant() + "' and (valid_to is null or valid_to > '" + clock.instant() + "')");
    }

    int summaryNotContinuing(Group g) throws Exception {
        for (JsonNode a : ok(get("/v1/kraal/summary", session(g.secretary(), g.id()))).path("areas")) {
            if ("renewal-not-continuing".equals(a.path("kind").asString()) || "renewal-not-continuing".equals(a.path("key").asString())
                    || a.toString().contains("renewal-not-continuing")) {
                return a.path("count").asInt();
            }
        }
        throw new AssertionError("no area");
    }

    // --- Turnover ---------------------------------------------------------------------------------------------

    @Test
    void on_its_first_day_the_new_round_takes_the_place_of_the_open_one_only_once() throws Exception {
        Group g = group(2);
        Family f = g.families().get(0);
        Family late = g.families().get(1);
        String mother = family(g, 0);
        allSteps(mother, f.moves());
        ok(complete(mother, f.moves()));
        allSteps(mother, f.stays());
        ok(complete(mother, f.stays()));

        goTo(g.start().minusDays(1), MADRID, 23, 59);
        turnover.review();
        assertThat(sql(g.id(), "select status from groups.round where id = '" + g.planned() + "'")).isEqualTo("pending_setup");
        dispatcher.dispatch();
        // Until then the kraal of the troop does not see who arrives.
        assertThat(opens(g.troopCoordinator(), g, f.moves(), "")).isIn(403, 404);
        assertThat(opens(g.cubsCoordinator(), g, f.moves(), "/health")).isEqualTo(200);

        goTo(g.start(), MADRID, 0, 1);
        // Two instances of the backend at once.
        List<CompletableFuture<RoundTurnover.Result>> both = List.of(CompletableFuture.supplyAsync(turnover::review),
                CompletableFuture.supplyAsync(turnover::review), CompletableFuture.supplyAsync(turnover::review));
        assertThat(both.stream().mapToInt(x -> x.join().rounds()).sum()).isEqualTo(1);
        assertThat(turnover.review().rounds()).isZero();
        assertThat(sql(g.id(), "select string_agg(status, ',' order by valid_from) from groups.round")).isEqualTo("closed,open");
        assertThat(sql(g.id(), "select started_at is not null from groups.round where id = '" + g.planned() + "'")).isEqualTo("t");
        // The caps of the new round are the ones that count, and the closed round keeps its own.
        assertThat(sql(g.id(), "select string_agg(capacity::text, ',' order by min_age) from groups.section")).isEqualTo("90,95");
        assertThat(sql(g.id(), "select string_agg(capacity::text, ',') from groups.round_section where round_id = '" + g.open() + "'"))
                .isEqualTo("80,80");
        // One event for the one who changes section, none for who stays in it.
        assertThat(events(g.id(), "groups.member-section-changed.v1", f.moves())).isEqualTo("1");
        assertThat(events(g.id(), "groups.member-section-changed.v1", null)).isEqualTo("1");
        dispatcher.dispatch();
        dispatcher.dispatch();
        assertThat(opens(g.cubsCoordinator(), g, f.moves(), "")).isIn(403, 404);
        assertThat(opens(g.cubsCoordinator(), g, f.moves(), "/health")).isIn(403, 404);
        assertThat(opens(g.troopCoordinator(), g, f.moves(), "")).isEqualTo(200);
        assertThat(opens(g.troopCoordinator(), g, f.moves(), "/health")).isEqualTo(200);
        assertThat(opens(g.cubsCoordinator(), g, f.stays(), "")).isEqualTo(200);
        assertThat(currentSection(g, f.moves())).isEqualTo(g.troop().toString());
        assertThat(currentSection(g, f.stays())).isEqualTo(g.cubs().toString());

        // Whoever did not finish loses nothing: same section, same access, and nobody removed them.
        assertThat(currentSection(g, late.moves())).isEqualTo(g.cubs().toString());
        assertThat(opens(g.cubsCoordinator(), g, late.moves(), "")).isEqualTo(200);
        assertThat(sql(g.id(), "select count(*) from groups.withdrawal")).isEqualTo("0");
        JsonNode t = tracking(g, g.coordinator(), "");
        assertThat(t.path("totals").path("renewed").asInt()).isEqualTo(2);
        assertThat(t.path("totals").path("notStarted").asInt()).isEqualTo(2);
    }

    @Test
    void the_new_day_is_the_one_of_the_groups_time_zone() throws Exception {
        ZoneId canary = ZoneId.of("Atlantic/Canary");
        Group g = group(1, canary);
        // Midnight in Madrid, 23:00 of the day before in the Canary Islands.
        goTo(g.start(), MADRID, 0, 1);
        turnover.review();
        assertThat(sql(g.id(), "select status from groups.round where id = '" + g.planned() + "'")).isEqualTo("pending_setup");
        goTo(g.start(), canary, 0, 1);
        turnover.review();
        assertThat(sql(g.id(), "select status from groups.round where id = '" + g.planned() + "'")).isEqualTo("open");
    }

    @Test
    void a_round_planned_without_opening_its_renewal_never_starts_by_itself() throws Exception {
        Group g = planned(1, MADRID);
        goTo(g.start().plusDays(2), MADRID);
        turnover.review();
        assertThat(sql(g.id(), "select status from groups.round where id = '" + g.open() + "'")).isEqualTo("open");
        assertThat(sql(g.id(), "select status from groups.round where id = '" + g.planned() + "'")).isEqualTo("pending_setup");
    }

    @Test
    void a_family_that_did_not_finish_can_do_it_after_the_round_started_until_the_deadline() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String mother = family(g, 0);
        ok(step(mother, f.moves(), "decision", "continues"));
        goTo(g.start().plusDays(1), MADRID);
        assertThat(turnover.review().rounds()).isEqualTo(1);
        JsonNode m = member(renewal(mother), f.moves());
        assertThat(m.path("steps").path("decision").path("answer").asString()).as("what was saved is kept").isEqualTo("continues");
        assertThat(m.path("from").path("id").asString()).isEqualTo(g.cubs().toString());
        allSteps(mother, f.moves());
        ok(complete(mother, f.moves()));
        ok(complete(mother, f.moves()));
        dispatcher.dispatch();
        // From now, not from the first day of the round: nothing is rewritten, and there is no gap in between.
        assertThat(currentSection(g, f.moves())).isEqualTo(g.troop().toString());
        assertThat(sql(g.id(), "select a.valid_to = b.valid_from and b.valid_from > (timestamp '" + g.start()
                + " 00:00' at time zone 'Europe/Madrid') from groups.membership a join groups.membership b on b.person_id = a.person_id"
                + " where a.person_id = '" + f.moves() + "' and a.round_id = '" + g.open() + "' and b.round_id = '" + g.planned() + "'"))
                .isEqualTo("t");
        assertThat(events(g.id(), "groups.member-section-changed.v1", f.moves())).isEqualTo("1");
        assertThat(opens(g.troopCoordinator(), g, f.moves(), "")).isEqualTo(200);
        assertThat(opens(g.cubsCoordinator(), g, f.moves(), "")).isIn(403, 404);
        assertThat(member(renewal(mother), f.moves()).path("status").asString()).isEqualTo("completed");
        // After the deadline, only the coordination can give more time.
        goTo(g.start().plusDays(6), MADRID);
        problem(step(mother, f.stays(), "decision", "continues"), 409, "renewal-closed");
        ok(extend(g, g.coordinator(), g.start().plusDays(20)));
        ok(step(mother, f.stays(), "decision", "continues"));
    }

    @Test
    void the_earlier_round_can_still_be_consulted_with_its_signatures() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String mother = family(g, 0);
        // Signed for the round that ends: every consent, through package 06.
        List<String> old = new ArrayList<>();
        for (JsonNode d : ok(app("GET", "/v1/family/children/" + f.moves() + "/documents", mother, null)).path("documents")) {
            String type = d.path("type").path("id").asString();
            JsonNode t = ok(app("GET", "/v1/family/documents/" + type + "/text?memberId=" + f.moves(), mother, null));
            String id = Ids.newId().toString();
            ok(app("POST", "/v1/family/signatures", mother, "{\"versionId\":\"" + t.path("versionId").asString() + "\",\"language\":\""
                    + t.path("language").asString() + "\",\"wording\":\"" + t.path("wording").asString() + "\",\"sha256\":\""
                    + t.path("sha256").asString() + "\",\"items\":[{\"id\":\"" + id + "\",\"memberId\":\"" + f.moves() + "\""
                    + ("yes-no".equals(t.path("answerKind").asString()) ? ",\"answer\":\"no\"" : "") + "}]}"));
            old.add(type + "/" + id);
        }
        assertThat(old).isNotEmpty();
        allSteps(mother, f.moves());
        ok(complete(mother, f.moves()));
        goTo(g.start().plusDays(3), MADRID);
        assertThat(turnover.review().rounds()).isEqualTo(1);
        dispatcher.dispatch();

        String coordinator = session(g.coordinator(), g.id());
        JsonNode rounds = ok(get("/v1/kraal/rounds", coordinator)).path("rounds");
        assertThat(rounds.toString()).contains(g.open().toString(), "\"closed\"");
        JsonNode earlier = ok(get("/v1/kraal/rounds/" + g.open(), coordinator));
        assertThat(earlier.path("status").asString()).isEqualTo("closed");
        assertThat(earlier.path("name").asString()).isEqualTo("Ronda actual");
        for (String o : old) {
            String type = o.split("/")[0];
            String id = o.split("/")[1];
            JsonNode detail = ok(app("GET", "/v1/family/children/" + f.moves() + "/documents/" + type, mother, null));
            JsonNode signature = null;
            for (JsonNode s : detail.path("signatures")) {
                if (s.path("id").asString().equals(id)) {
                    signature = s;
                }
            }
            assertThat(signature).as("the signature of the earlier round, in %s", detail).isNotNull();
            assertThat(signature.path("roundName").asString()).isEqualTo("Ronda actual");
            assertThat(detail.path("signatures").size()).as("and the one of the new round").isGreaterThanOrEqualTo(2);
            assertThat(get("/v1/kraal/signatures/" + id + "/copy", coordinator).statusCode()).isEqualTo(200);
            assertThat(app("GET", "/v1/family/signatures/" + id + "/copy", mother, null).statusCode()).isEqualTo(200);
        }
    }

    // --- Withdrawal -------------------------------------------------------------------------------------------

    @Test
    void a_withdrawal_closes_the_kraals_access_and_keeps_the_history() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String mother = family(g, 0);
        String secretary = session(g.secretary(), g.id());
        ok(step(mother, f.moves(), "decision", "not-continuing"));
        assertThat(summaryNotContinuing(g)).isEqualTo(1);
        assertThat(tracked(tracking(g, g.secretary(), "?status=not_continuing"), f.moves())).isNotNull();

        LocalDate yesterday = today(MADRID).minusDays(1);
        UUID id = Ids.newId();
        // Nothing runs the dispatcher here: the access is closed before the answer.
        JsonNode w = ok(withdraw(secretary, f.moves(), id, yesterday));
        assertThat(w.path("effective").asBoolean()).isTrue();
        assertThat(w.path("lastDay").asString()).isEqualTo(yesterday.toString());
        assertThat(w.path("section").path("id").asString()).isEqualTo(g.cubs().toString());
        assertThat(w.path("registeredBy").path("name").asString()).isEqualTo("Secretaría");
        FgaObject member = FgaObject.member(f.moves());
        assertThat(permissions.can(g.cubsCoordinator().account(), Relations.VIEW_IN_KRAAL, member)).isFalse();
        assertThat(permissions.can(g.coordinator().account(), Relations.VIEW_HEALTH, member)).isFalse();
        assertThat(opens(g.cubsCoordinator(), g, f.moves(), "")).isIn(403, 404);
        assertThat(opens(g.coordinator(), g, f.moves(), "/health")).isIn(403, 404);
        // The record stays, for the secretary and the group coordination.
        assertThat(opens(g.secretary(), g, f.moves(), "")).isEqualTo(200);
        assertThat(opens(g.coordinator(), g, f.moves(), "")).isEqualTo(200);
        assertThat(sql(g.id(), "select valid_to = (timestamp '" + today(MADRID) + " 00:00' at time zone 'Europe/Madrid')"
                + " from groups.membership where person_id = '" + f.moves() + "'")).isEqualTo("t");
        assertThat(currentSection(g, f.moves())).isNull();
        assertThat(currentSection(g, f.stays())).as("the brother goes on").isEqualTo(g.cubs().toString());

        // Not in the inbox any more, but told apart in the tracking; the family sees it and still has its data.
        assertThat(summaryNotContinuing(g)).isZero();
        JsonNode t = tracking(g, g.secretary(), "");
        assertThat(t.path("totals").path("notContinuing").asInt()).isZero();
        assertThat(t.path("totals").path("withdrawn").asInt()).isEqualTo(1);
        assertThat(tracked(t, f.moves()).path("lastDay").asString()).isEqualTo(yesterday.toString());
        assertThat(tracked(tracking(g, g.secretary(), "?status=not_continuing"), f.moves())).isNull();
        JsonNode m = member(renewal(mother), f.moves());
        assertThat(m.path("withdrawn").asBoolean()).isTrue();
        assertThat(m.path("status").asString()).isEqualTo("not_continuing");
        assertThat(m.path("canAct").asBoolean()).isFalse();
        assertThat(m.path("canSign").asBoolean()).isFalse();
        assertThat(m.path("canAnswerHealth").asBoolean()).isFalse();
        ok(app("GET", "/v1/family/children/" + f.moves(), mother, null));
        ok(app("GET", "/v1/family/children/" + f.moves() + "/health", mother, null));
        ok(app("GET", "/v1/family/home", mother, null));

        // Not reversible: neither the family changes its mind nor there is a second withdrawal.
        problem(step(mother, f.moves(), "decision", "continues"), 409, "member-withdrawn");
        problem(complete(mother, f.moves()), 409, "member-withdrawn");
        problem(submit("PUT", "/v1/kraal/rounds/" + g.planned() + "/members/" + f.moves() + "/stay",
                session(g.coordinator(), g.id()), "{\"stays\":true}"), 409, "member-withdrawn");
        problem(withdraw(secretary, f.moves(), Ids.newId(), yesterday), 409, "member-withdrawn");
        // The same one again is a retry; with other content, not.
        assertThat(ok(withdraw(secretary, f.moves(), id, yesterday)).path("id").asString()).isEqualTo(id.toString());
        problem(withdraw(secretary, f.moves(), id, yesterday.minusDays(1)), 400, "invalid-request");
        assertThat(events(g.id(), "groups.person-withdrawn.v1", f.moves())).isEqualTo("1");
        // The event has ids and a date, nothing about the person.
        String event = sql(g.id(), "select envelope::text from groups.outbox where type = 'groups.person-withdrawn.v1'");
        assertThat(event).doesNotContain("Mayor").doesNotContain("Inventado");
    }

    @Test
    void with_a_future_last_day_everything_stays_until_it_passes() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String mother = family(g, 0);
        // They had renewed; the withdrawal annuls the membership that had not started.
        allSteps(mother, f.moves());
        ok(complete(mother, f.moves()));
        LocalDate last = today(MADRID).plusDays(3);
        JsonNode w = ok(withdraw(session(g.coordinator(), g.id()), f.moves(), Ids.newId(), last));
        assertThat(w.path("effective").asBoolean()).isFalse();
        goTo(last, MADRID, 23, 59);
        turnover.review();
        dispatcher.dispatch();
        assertThat(opens(g.cubsCoordinator(), g, f.moves(), "/health")).isEqualTo(200);
        assertThat(events(g.id(), "groups.person-withdrawn.v1", f.moves())).isEqualTo("0");

        goTo(last.plusDays(1), MADRID, 0, 1);
        assertThat(turnover.review().withdrawals()).isEqualTo(1);
        assertThat(turnover.review().withdrawals()).isZero();
        dispatcher.dispatch();
        assertThat(opens(g.cubsCoordinator(), g, f.moves(), "/health")).isIn(403, 404);
        assertThat(opens(g.secretary(), g, f.moves(), "")).isEqualTo(200);
        assertThat(events(g.id(), "groups.person-withdrawn.v1", f.moves())).isEqualTo("1");

        goTo(g.start(), MADRID);
        assertThat(turnover.review().rounds()).isEqualTo(1);
        dispatcher.dispatch();
        assertThat(currentSection(g, f.moves())).isNull();
        assertThat(events(g.id(), "groups.member-section-changed.v1", f.moves())).isEqualTo("0");
        assertThat(opens(g.troopCoordinator(), g, f.moves(), "")).isIn(403, 404);
        assertThat(sql(g.id(), "select count(*) from groups.membership where person_id = '" + f.moves() + "'"))
                .as("both rows stay in the history").isEqualTo("2");
    }

    @Test
    void whoever_did_not_finish_can_be_withdrawn_after_the_round_started() throws Exception {
        Group g = group(1);
        UUID member = g.families().get(0).stays();
        goTo(g.start().plusDays(2), MADRID);
        assertThat(turnover.review().rounds()).isEqualTo(1);
        // With the last day of the round that ended: they were never in the new one.
        ok(withdraw(session(g.secretary(), g.id()), member, Ids.newId(), g.start().minusDays(1)));
        assertThat(currentSection(g, member)).isNull();
        assertThat(opens(g.cubsCoordinator(), g, member, "")).isIn(403, 404);
        assertThat(tracking(g, g.coordinator(), "").path("totals").path("withdrawn").asInt()).isEqualTo(1);
    }

    @Test
    void the_last_day_is_within_their_time_in_the_group() throws Exception {
        Group g = group(1);
        UUID member = g.families().get(0).moves();
        String secretary = session(g.secretary(), g.id());
        for (LocalDate day : List.of(g.start().minusYears(1).minusDays(1), g.start())) {
            JsonNode bad = problem(withdraw(secretary, member, Ids.newId(), day), 400, "invalid-request");
            assertThat(bad.path("fields").toString()).contains("lastDay");
        }
        JsonNode bad = problem(submit("POST", "/v1/kraal/members/" + member + "/withdrawal", secretary, "{}"), 400, "invalid-request");
        assertThat(bad.path("fields").toString()).contains("id").contains("lastDay");
        // A guardian is not a member; an unknown person does not exist.
        problem(withdraw(secretary, g.families().get(0).father(), Ids.newId(), today(MADRID)), 404, "not-found");
        problem(withdraw(secretary, Ids.newId(), Ids.newId(), today(MADRID)), 404, "not-found");
        assertThat(sql(g.id(), "select count(*) from groups.withdrawal")).isEqualTo("0");
    }

    @Test
    void two_withdrawals_or_a_withdrawal_and_a_completion_at_once_leave_one_result() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        String mother = family(g, 0);
        String secretary = session(g.secretary(), g.id());
        String coordinator = session(g.coordinator(), g.id());
        allSteps(mother, f.moves());
        LocalDate last = today(MADRID).minusDays(1);
        List<CompletableFuture<HttpResponse<String>>> calls = List.of(async(() -> withdraw(secretary, f.moves(), Ids.newId(), last)),
                async(() -> withdraw(coordinator, f.moves(), Ids.newId(), last)), async(() -> complete(mother, f.moves())));
        List<Integer> withdrawals = List.of(calls.get(0).join().statusCode(), calls.get(1).join().statusCode());
        assertThat(withdrawals).containsExactlyInAnyOrder(200, 409);
        assertThat(calls.get(2).join().statusCode()).isIn(200, 409);
        // Whatever the order, they are out: no membership is current today nor when the round starts.
        assertThat(currentSection(g, f.moves())).isNull();
        goTo(g.start(), MADRID);
        turnover.review();
        assertThat(currentSection(g, f.moves())).isNull();
        assertThat(sql(g.id(), "select count(*) from groups.withdrawal")).isEqualTo("1");
    }

    interface Call {
        HttpResponse<String> run() throws Exception;
    }

    static CompletableFuture<HttpResponse<String>> async(Call c) {
        return CompletableFuture.supplyAsync(() -> {
            try {
                return c.run();
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        });
    }

    @Test
    void linking_a_guardian_after_the_withdrawal_does_not_bring_the_kraals_access_back() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        ok(withdraw(session(g.secretary(), g.id()), f.moves(), Ids.newId(), today(MADRID).minusDays(1)));
        // What groups publishes when a guardian of somebody with no current section gets an account.
        sql(g.id(), "insert into groups.outbox (id, tenant_id, type, schema_version, next_attempt_at, envelope, created_at)"
                + " select gen_random_uuid(), tenant_id, 'groups.guardian-linked.v1', 1, created_at, jsonb_set(jsonb_set(jsonb_set(envelope, '{type}', '\"groups.guardian-linked.v1\"'),"
                + " '{id}', to_jsonb(gen_random_uuid()::text)), '{data}', '{\"accountId\":\"" + g.families().get(0).mother().account()
                + "\",\"personId\":\"" + f.father() + "\",\"members\":[{\"memberId\":\"" + f.moves() + "\",\"rights\":[\"view\"]}]}'),"
                + " created_at from groups.outbox where type = 'groups.person-withdrawn.v1'");
        dispatcher.dispatch();
        FgaObject member = FgaObject.member(f.moves());
        assertThat(permissions.can(g.coordinator().account(), Relations.VIEW_HEALTH, member)).isFalse();
        assertThat(permissions.can(g.families().get(0).mother().account(), Relations.VIEW_HEALTH, member)).isTrue();
    }

    // --- Consumers --------------------------------------------------------------------------------------------

    @Test
    void the_events_of_one_group_never_move_the_permissions_of_another() throws Exception {
        Group a = group(1);
        Group b = group(1);
        // Same event twice for A (redelivery): the consumer is idempotent; and B's members are untouched.
        UUID inA = a.families().get(0).moves();
        UUID inB = b.families().get(0).moves();
        ok(withdraw(session(a.secretary(), a.id()), inA, Ids.newId(), today(MADRID).minusDays(1)));
        sql(a.id(), "update groups.outbox set delivered_at = null where type = 'groups.person-withdrawn.v1'");
        dispatcher.dispatch();
        assertThat(permissions.can(a.coordinator().account(), Relations.VIEW_HEALTH, FgaObject.member(inA))).isFalse();
        assertThat(permissions.can(b.coordinator().account(), Relations.VIEW_HEALTH, FgaObject.member(inB))).isTrue();
        assertThat(permissions.can(b.coordinator().account(), Relations.VIEW_IN_KRAAL, FgaObject.member(inA))).isFalse();
        // The group of the relations is the envelope's (the row's tenant), never one from the data.
        assertThat(permissions.can(a.secretary().account(), Relations.VIEW_IN_KRAAL, FgaObject.member(inA))).isTrue();
        assertThat(sql(b.id(), "select count(*) from groups.outbox where type in ('groups.person-withdrawn.v1',"
                + " 'groups.member-section-changed.v1')")).isEqualTo("0");
    }

    // --- Reminders --------------------------------------------------------------------------------------------

    @Test
    void the_reminder_is_one_a_day_generic_and_only_for_who_has_not_finished() throws Exception {
        // From the start and never back: the outbox does not see an event of later. At noon there are no quiet hours.
        goTo(today(MADRID), MADRID);
        Group g = group(4);
        Family untouched = g.families().get(0);
        Family leaving = g.families().get(1);
        Family done = g.families().get(2);
        Family withdrawn = g.families().get(3);
        String leaver = family(g, 1);
        ok(step(leaver, leaving.moves(), "decision", "not-continuing"));
        ok(step(leaver, leaving.stays(), "decision", "not-continuing"));
        String finisher = family(g, 2);
        for (UUID m : List.of(done.moves(), done.stays())) {
            allSteps(finisher, m);
            ok(complete(finisher, m));
        }
        for (UUID m : List.of(withdrawn.moves(), withdrawn.stays())) {
            ok(withdraw(session(g.secretary(), g.id()), m, Ids.newId(), today(MADRID).plusDays(1)));
        }
        assertThat(tracking(g, g.coordinator(), "").path("remindableAccounts").asInt()).isEqualTo(1);

        JsonNode r = ok(remind(g, g.coordinator(), "{}"));
        assertThat(r.path("reminded").asInt()).isEqualTo(1);
        assertThat(reminders(untouched)).hasSize(1);
        for (Family f : List.of(leaving, done, withdrawn)) {
            assertThat(reminders(f)).isEmpty();
        }
        String text = reminders(untouched).get(0).text();
        assertThat(text).contains(g.name()).doesNotContain("Mayor").doesNotContain("Peque").doesNotContain("salud");
        JsonNode t = tracking(g, g.coordinator(), "");
        assertThat(t.path("remindableAccounts").asInt()).isZero();
        assertThat(tracked(t, untouched.moves()).path("lastRemindedAt").isString()).isTrue();
        assertThat(tracked(t, leaving.moves()).path("lastRemindedAt").isMissingNode()).isTrue();

        // Again the same day, also at once: nothing more goes out.
        List<CompletableFuture<HttpResponse<String>>> again = List.of(async(() -> remind(g, g.coordinator(), "{}")),
                async(() -> remind(g, g.coordinator(), "{\"memberIds\":[\"" + untouched.moves() + "\"]}")));
        for (CompletableFuture<HttpResponse<String>> x : again) {
            assertThat(ok(x.join()).path("reminded").asInt()).isZero();
        }
        assertThat(read(again.get(0).join()).path("alreadyRemindedToday").asInt()).isEqualTo(1);
        assertThat(reminders(untouched)).hasSize(1);
        goTo(today(MADRID).plusDays(1), MADRID);
        assertThat(ok(remind(g, g.coordinator(), "{}")).path("reminded").asInt()).isEqualTo(1);
        assertThat(reminders(untouched)).hasSize(2);

        problem(remind(g, g.coordinator(), "{\"memberIds\":[\"" + Ids.newId() + "\"]}"), 400, "invalid-request");
        // Naming somebody who does not continue sends nothing.
        assertThat(ok(remind(g, g.coordinator(), "{\"memberIds\":[\"" + leaving.moves() + "\"]}")).path("reminded").asInt()).isZero();
        goTo(g.start().plusDays(6), MADRID);
        problem(remind(g, g.coordinator(), "{}"), 409, "renewal-deadline-passed");
    }

    // --- Deadline ---------------------------------------------------------------------------------------------

    @Test
    void the_deadline_only_gets_longer() throws Exception {
        Group g = planned(1, MADRID);
        LocalDate deadline = g.start().plusDays(5);
        problem(extend(g, g.coordinator(), deadline.plusDays(1)), 409, "renewal-not-open");
        problem(remind(g, g.coordinator(), "{}"), 409, "renewal-not-open");
        openRenewal(g);
        for (Object bad : List.of(deadline.minusDays(1), g.start().plusYears(1))) {
            assertThat(problem(extend(g, g.coordinator(), bad), 400, "invalid-request").path("fields").toString())
                    .contains("renewalDeadline");
        }
        ok(extend(g, g.coordinator(), deadline));
        assertThat(ok(extend(g, g.coordinator(), deadline.plusDays(7))).path("renewalDeadline").asString())
                .isEqualTo(deadline.plusDays(7).toString());
        ok(extend(g, g.coordinator(), deadline.plusDays(7)));
        assertThat(renewal(family(g, 0)).path("deadline").asString()).isEqualTo(deadline.plusDays(7).toString());
        // Once it has passed it can still be given.
        goTo(deadline.plusDays(8), MADRID);
        turnover.review();
        assertThat(renewal(family(g, 0)).path("open").asBoolean()).isFalse();
        ok(extend(g, g.coordinator(), deadline.plusDays(30)));
        assertThat(renewal(family(g, 0)).path("open").asBoolean()).isTrue();
        problem(submit("PUT", "/v1/kraal/rounds/" + g.open() + "/renewal-deadline", session(g.coordinator(), g.id()),
                "{\"renewalDeadline\":\"" + deadline.plusDays(40) + "\"}"), 409, "renewal-not-open");
    }

    // --- Time -------------------------------------------------------------------------------------------------

    /** One user at a time on a group of 80 members; the 200 groups at once are in {@link RenewalLoadTest}. */
    @Test
    void p95_of_the_renewal_is_below_500_ms_for_reads_and_1_s_for_writes() throws Exception {
        Group g = group(40);
        String coordinator = session(g.coordinator(), g.id());
        List<Long> reads = new ArrayList<>();
        List<Long> writes = new ArrayList<>();
        for (int i = 0; i < 40; i++) {
            String mother = family(g, i);
            UUID m = g.families().get(i).moves();
            reads.add(ms(() -> get("/v1/kraal/rounds/" + g.planned() + "/tracking", coordinator)));
            reads.add(ms(() -> app("GET", "/v1/family/renewal", mother, null)));
            reads.add(ms(() -> app("GET", "/v1/family/home", mother, null)));
            writes.add(ms(() -> app("PUT", "/v1/family/renewal/members/" + m, mother, stepBody(0, "decision", "continues"))));
            writes.add(ms(() -> app("PUT", "/v1/family/renewal/members/" + m, mother, stepBody(1, "data", "unchanged"))));
        }
        assertThat(p95(reads)).as("reads, ms: %s", reads).isLessThan(500);
        assertThat(p95(writes)).as("writes, ms: %s", writes).isLessThan(1000);
    }

    static long ms(Call c) throws Exception {
        long start = System.nanoTime();
        ok(c.run());
        return (System.nanoTime() - start) / 1_000_000;
    }

    static long p95(List<Long> all) {
        return all.stream().sorted().toList().get((int) Math.ceil(all.size() * 0.95) - 1);
    }

    // --- Leaks and permissions --------------------------------------------------------------------------------

    @Test
    void another_group_never_sees_or_touches_any_of_it() throws Exception {
        Group a = group(1);
        Group b = group(1);
        UUID inA = a.families().get(0).moves();
        LocalDate day = today(MADRID).minusDays(1);
        String secretary = session(b.secretary(), b.id());
        String coordinator = session(b.coordinator(), b.id());
        problem(withdraw(secretary, inA, Ids.newId(), day), 404, "not-found");
        problem(submit("PUT", "/v1/kraal/rounds/" + a.planned() + "/renewal-deadline", coordinator,
                "{\"renewalDeadline\":\"" + a.start().plusDays(9) + "\"}"), 404, "not-found");
        problem(submit("POST", "/v1/kraal/rounds/" + a.planned() + "/remind", coordinator, "{}"), 404, "not-found");
        JsonNode bad = problem(submit("POST", "/v1/kraal/rounds/" + b.planned() + "/remind", coordinator,
                "{\"memberIds\":[\"" + inA + "\"]}"), 400, "invalid-request");
        assertThat(bad.toString()).doesNotContain("Mayor");
        problem(get("/v1/kraal/rounds/" + a.planned() + "/tracking?status=withdrawn", coordinator), 404, "not-found");
        // The id of a withdrawal of A cannot be reused in B, nor tells anything about it.
        UUID id = Ids.newId();
        ok(withdraw(session(a.secretary(), a.id()), inA, id, day));
        HttpResponse<String> reused = withdraw(secretary, b.families().get(0).moves(), id, day);
        problem(reused, 400, "invalid-request");
        assertThat(reused.body()).doesNotContain(inA.toString());
        assertThat(sql(b.id(), "select count(*) from groups.withdrawal")).isEqualTo("0");
        assertThat(sql(b.id(), "select count(*) from groups.renewal_reminder")).isEqualTo("0");
        assertThat(sql(a.id(), "select renewal_deadline from groups.round where id = '" + a.planned() + "'"))
                .isEqualTo(a.start().plusDays(5).toString());
        assertThat(reminders(a.families().get(0))).isEmpty();
        // The seeded groups: whoever left Brezo is seen by Brezo's secretary only.
        assertThat(get("/v1/kraal/members/" + TEO, seeded("pablo", "brezo")).statusCode()).isEqualTo(200);
        problem(get("/v1/kraal/members/" + ICO, seeded("pablo", "brezo")), 404, "not-found");
        problem(get("/v1/kraal/members/" + TEO, seeded("tomas", "drago")), 404, "not-found");
    }

    @Test
    void only_who_may_does_it_and_nobody_without_a_session() throws Exception {
        Group g = group(1);
        Family f = g.families().get(0);
        LocalDate day = today(MADRID);
        for (Adult who : List.of(g.cubsCoordinator(), g.troopCoordinator(), f.mother())) {
            String token = session(who, g.id());
            problem(withdraw(token, f.moves(), Ids.newId(), day), 403, "forbidden");
            problem(withdraw(token, Ids.newId(), Ids.newId(), day), 403, "forbidden");
            problem(remind(g, who, "{}"), 403, "forbidden");
            problem(extend(g, who, g.start().plusDays(9)), 403, "forbidden");
        }
        // The secretary handles withdrawals; following and reminding is the group coordination's.
        problem(remind(g, g.secretary(), "{}"), 403, "forbidden");
        problem(extend(g, g.secretary(), g.start().plusDays(9)), 403, "forbidden");
        JsonNode t = tracking(g, g.secretary(), "?status=pending");
        assertThat(tracked(t, f.moves())).as("the secretary sees totals and only who leaves").isNull();
        assertThat(t.path("remindableAccounts").isMissingNode()).isTrue();
        problem(get("/v1/kraal/rounds/" + g.planned() + "/tracking?status=other", session(g.coordinator(), g.id())), 400,
                "invalid-request");
        String body = "{\"id\":\"" + Ids.newId() + "\",\"lastDay\":\"" + day + "\"}";
        assertThat(submit("POST", "/v1/kraal/members/" + f.moves() + "/withdrawal", null, body).statusCode()).isEqualTo(401);
        assertThat(submit("POST", "/v1/kraal/rounds/" + g.planned() + "/remind", null, "{}").statusCode()).isEqualTo(401);
        assertThat(submit("PUT", "/v1/kraal/rounds/" + g.planned() + "/renewal-deadline", null,
                "{\"renewalDeadline\":\"" + day + "\"}").statusCode()).isEqualTo(401);
        // The relation of a former member gives nothing to anybody but the secretary and the group coordination.
        assertThat(permissions.can(SeedData.accountId("raul"), Relations.VIEW_IN_KRAAL, FgaObject.member(TEO))).isFalse();
        assertThat(permissions.can(SeedData.accountId("marta"), Relations.VIEW_HEALTH, FgaObject.member(TEO))).isFalse();
        assertThat(permissions.can(SeedData.accountId("pablo"), Relations.REVIEW_AS_SECRETARY, FgaObject.member(TEO))).isFalse();
        ok(withdraw(session(g.coordinator(), g.id()), f.stays(), Ids.newId(), day));
        assertThat(sql(g.id(), "select count(*) from groups.withdrawal")).isEqualTo("1");
    }
}
