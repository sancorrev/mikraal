package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SyntheticGroups.Family;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.id.Ids;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Package 13, third part: fees for many, the plan of whoever comes in and the sibling discount. Made-up data. */
class FeesTest extends PaymentFlowTest {

    private static final String FEES = "/v1/kraal/fees";
    private static final String PLANS = "/v1/kraal/payment-plans";

    private static String fee(UUID id, String title, int cents, UUID section, boolean discount, LocalDate... days) {
        return "{\"id\":\"" + id + "\",\"title\":\"" + title + "\",\"amountCents\":" + cents + ",\"allSections\":" + (section == null)
                + ",\"sectionIds\":[" + (section == null ? "" : "\"" + section + "\"") + "],\"dueDates\":["
                + Arrays.stream(days).map(d -> "\"" + d + "\"").collect(Collectors.joining(",")) + "],\"siblingDiscount\":" + discount + "}";
    }

    private void discount(Group g, int two, int more) throws Exception {
        JsonNode s = ok(submit("PUT", "/v1/kraal/treasury-settings/sibling-discount", treasurer(g),
                "{\"twoPercent\":" + two + ",\"threeOrMorePercent\":" + more + "}"));
        assertThat(s.path("siblingDiscount").path("twoPercent").asInt()).isEqualTo(two);
    }

    /** Registered by hand in the cubs, with those guardians. */
    private UUID joins(Group g, UUID... guardians) throws Exception {
        UUID member = Ids.newId();
        String who = Arrays.stream(guardians).map(t -> "{\"id\":\"" + t + "\",\"name\":\"Madre\",\"surnames\":\"Inventada\",\"relationship\":\"mother\","
                + "\"rights\":[\"view\",\"sign\",\"pay\"]}").collect(Collectors.joining(","));
        ok(submit("POST", "/v1/kraal/members", session(g.secretary(), g.id()), "{\"id\":\"" + member + "\",\"name\":\"Nueva\",\"surnames\":"
                + "\"Inventada\",\"birthDate\":\"" + today(MADRID).minusYears(9) + "\",\"sectionId\":\"" + g.cubs() + "\",\"guardians\":[" + who + "]}"));
        events();
        return member;
    }

    private JsonNode planOf(Group g, UUID member) throws Exception {
        for (JsonNode p : ok(get(PLANS, treasurer(g))).path("plans")) {
            if (p.path("member").path("id").asString().equals(member.toString())) {
                return p;
            }
        }
        throw new AssertionError("No plan for " + member);
    }

    private HttpResponse<String> adjust(String token, JsonNode plan, String reason, String lines) throws Exception {
        return submit("PUT", PLANS + "/" + id(plan), token, "{\"version\":" + plan.path("version").asLong() + ",\"reason\":\"" + reason + "\",\"lines\":["
                + lines + "]}");
    }

    private HttpResponse<String> confirm(String token, JsonNode plan) throws Exception {
        return submit("POST", PLANS + "/" + id(plan) + "/confirm", token, "{\"version\":" + plan.path("version").asLong() + "}");
    }

    private static String line(JsonNode line, int cents, LocalDate due) {
        return "{\"id\":\"" + id(line) + "\",\"amountCents\":" + cents + ",\"dueDate\":\"" + due + "\"}";
    }

    @Test
    void a_fee_in_parts_is_asked_of_its_section_with_the_discount() throws Exception {
        Group g = paying(2);
        discount(g, 10, 25);
        String t = treasurer(g);
        UUID id = Ids.newId();
        String body = fee(id, "Cuota de ronda", 10000, g.cubs(), true, in(0), in(30), in(60));
        JsonNode f = ok(submit("POST", FEES, t, body));
        assertThat(ok(submit("POST", FEES, t, body))).isEqualTo(f);
        problem(submit("POST", FEES, t, body.replace("10000", "10001")), 409, "conflict");
        // Two siblings: 90 euros in three parts each.
        for (Family fam : g.families()) {
            for (UUID m : List.of(fam.moves(), fam.stays())) {
                assertThat(owed(m)).containsExactly("1 3000 334 pending", "2 3000 333 pending", "3 3000 333 pending");
            }
        }
        assertThat(f.path("members").asInt()).isEqualTo(4);
        assertThat(f.path("askedCents").asLong()).isEqualTo(36000);
        assertThat(f.path("instalments").get(0).path("amountCents").asInt()).isEqualTo(3334);
        assertThat(treasuryEvents(g, "payments-requested")).as("one for each member, not for each part").hasSize(4);
        JsonNode mine = overview(mother(g, 0));
        assertThat(mine.path("toPay")).hasSize(6);
        assertThat(mine.path("toPay").get(0).path("instalment").path("of").asInt()).isEqualTo(3);

        String mother = mother(g, 0);
        UUID first = id(mine.path("toPay").get(0));
        JsonNode d = mine(mother, first);
        assertThat(d.path("siblingDiscountCents").asInt()).isEqualTo(334);
        ok(verify(t, first, proof(mother, first)));

        // Closing it: what is left is no longer asked for.
        JsonNode closed = ok(submit("POST", FEES + "/" + id + "/close", t, "{\"cancelUnpaid\":true}"));
        assertThat(closed.path("status").asString()).isEqualTo("closed");
        assertThat(closed.path("askedCents").asLong()).isEqualTo(3000);
        assertThat(closed.path("paidCents").asLong()).isEqualTo(3000);
        ok(submit("POST", FEES + "/" + id + "/close", t, "{\"cancelUnpaid\":true}"));
        assertThat(ok(get(FEES, t)).path("fees")).hasSize(1);
        assertThat(overview(mother(g, 1)).path("toPay")).isEmpty();
    }

    private static List<String> shares(JsonNode preview) {
        List<String> r = new ArrayList<>();
        preview.path("shares").forEach(s -> {
            List<String> parts = new ArrayList<>();
            s.path("instalments").forEach(i -> parts.add(i.path("amountCents").asString()));
            r.add(s.path("siblings").asInt() + ": " + s.path("members").asInt() + " x " + s.path("totalCents").asInt() + " = " + String.join("+", parts));
        });
        return r;
    }

    @Test
    void what_a_fee_would_ask_for_is_known_before_setting_it_up() throws Exception {
        Group g = paying(2);
        discount(g, 10, 25);
        String t = treasurer(g);
        UUID id = Ids.newId();
        String body = fee(id, "Cuota de ronda", 10000, g.cubs(), true, in(0), in(30), in(60));
        JsonNode p = ok(submit("POST", FEES + "/preview", t, body));
        assertThat(p.path("members").asInt()).isEqualTo(4);
        assertThat(shares(p)).containsExactly("0: 0 x 10000 = 3334+3333+3333", "1: 4 x 9000 = 3000+3000+3000", "2: 0 x 7500 = 2500+2500+2500");
        assertThat(p.path("shares").get(0).path("instalments").get(1).path("dueDate").asString()).isEqualTo(in(30).toString());
        // It saves nothing, and setting it up asks for just that.
        assertThat(ok(get(FEES, t)).path("fees")).isEmpty();
        assertThat(owed(g.families().get(0).moves())).isEmpty();
        JsonNode f = ok(submit("POST", FEES, t, body));
        assertThat(f.path("members").asInt()).isEqualTo(4);
        assertThat(f.path("askedCents").asLong()).isEqualTo(4 * 9000);

        assertThat(shares(ok(submit("POST", FEES + "/preview", t, fee(id, "x", 500, null, false, in(1)))))).containsExactly("0: 4 x 500 = 500");
        Group other = paying(1);
        for (String b : List.of(fee(id, "x", 0, null, false, in(1)), fee(id, "x", 100, null, false), fee(id, "x", 100, null, false, in(-1)),
                fee(id, "x", 100, null, false, in(4), in(3)), fee(id, "x", 100, other.cubs(), false, in(1)), "{}")) {
            problem(submit("POST", FEES + "/preview", t, b), 400, "invalid-request");
        }
    }

    @Test
    void a_fee_that_makes_no_sense_is_not_set_up() throws Exception {
        Group g = paying(1);
        Group other = paying(1);
        String t = treasurer(g);
        LocalDate[] many = new LocalDate[13];
        for (int i = 0; i < many.length; i++) {
            many[i] = in(i);
        }
        for (String b : List.of(fee(Ids.newId(), " ", 100, null, false, in(1)), fee(Ids.newId(), "x", 0, null, false, in(1)),
                fee(Ids.newId(), "x", 100, null, false), fee(Ids.newId(), "x", 100, null, false, many), fee(Ids.newId(), "x", 100, null, false, in(-1)),
                fee(Ids.newId(), "x", 100, null, false, in(3), in(3)), fee(Ids.newId(), "x", 100, null, false, in(4), in(3)),
                fee(Ids.newId(), "x", 100, other.cubs(), false, in(1)), fee(Ids.newId(), "x", 100, null, false, in(1)).replace("true", "false"),
                "{}")) {
            assertThat(submit("POST", FEES, t, b).statusCode()).as(b).isEqualTo(400);
        }
        assertThat(owed(g.families().get(0).moves())).isEmpty();
        Group without = group(1);
        problem(submit("POST", FEES, treasurer(without), fee(Ids.newId(), "x", 100, null, false, in(1))), 409, "group-account-missing");
        // Of another group.
        UUID id = Ids.newId();
        ok(submit("POST", FEES, t, fee(id, "Cuota", 100, null, false, in(1))));
        problem(submit("POST", FEES + "/" + id + "/close", treasurer(other), "{\"cancelUnpaid\":true}"), 404, "not-found");
        problem(submit("POST", FEES, treasurer(other), fee(id, "Cuota", 100, null, false, in(1))), 409, "conflict");
        assertThat(ok(get(FEES, treasurer(other))).path("fees")).isEmpty();
        assertThat(owed(other.families().get(0).moves())).isEmpty();
    }

    @Test
    void whoever_comes_in_sees_nothing_until_the_treasury_confirms_their_plan() throws Exception {
        Group g = paying(2);
        String t = treasurer(g);
        ok(submit("POST", FEES, t, fee(Ids.newId(), "Cuota de ronda", 9000, null, false, in(0), in(30), in(60))));
        goTo(in(5), MADRID);
        t = treasurer(g);
        UUID member = joins(g, g.families().get(0).mother().person());
        assertThat(owed(member)).isEmpty();
        assertThat(overview(mother(g, 0)).toString()).doesNotContain(member.toString());
        assertThat(ok(get("/v1/kraal/payments-summary", t)).path("plansToConfirm").asInt()).isEqualTo(1);
        JsonNode plan = planOf(g, member);
        // What was due before they came in is not theirs.
        assertThat(plan.path("lines")).hasSize(2);
        assertThat(plan.path("totalCents").asInt()).isEqualTo(6000);
        assertThat(treasuryEvents(g, "payment-plan-proposed")).hasSize(1);

        JsonNode l1 = plan.path("lines").get(0);
        JsonNode l2 = plan.path("lines").get(1);
        problem(adjust(t, plan, " ", line(l1, 1000, in(25))), 400, "invalid-request");
        problem(adjust(t, plan, "Beca", line(l1, -1, in(25))), 400, "invalid-request");
        problem(adjust(t, plan, "Beca", "{\"id\":\"" + Ids.newId() + "\",\"amountCents\":1,\"dueDate\":\"" + in(25) + "\"}"), 400, "invalid-request");
        JsonNode adjusted = ok(adjust(t, plan, "Acordado con la familia", line(l1, 1000, in(28)) + "," + line(l2, 0, in(55))));
        assertThat(adjusted.path("totalCents").asInt()).isEqualTo(1000);
        problem(adjust(t, plan, "Otra vez", line(l1, 500, in(28))), 409, "payment-plan-changed");
        problem(confirm(t, plan), 409, "payment-plan-changed");

        // A new fee goes into the plan still to confirm.
        ok(submit("POST", FEES, t, fee(Ids.newId(), "Seguro", 1500, null, false, in(10))));
        JsonNode now = planOf(g, member);
        assertThat(now.path("totalCents").asInt()).isEqualTo(2500);
        assertThat(owed(member)).isEmpty();
        Group other = paying(1);
        problem(get(PLANS + "/" + id(plan), treasurer(other)), 404, "not-found");
        problem(confirm(treasurer(other), now), 404, "not-found");
        problem(adjust(treasurer(other), now, "x", line(l1, 1, in(28))), 404, "not-found");

        JsonNode done = ok(confirm(t, now));
        assertThat(done.path("status").asString()).isEqualTo("confirmed");
        assertThat(ok(confirm(t, now))).isEqualTo(done);
        problem(adjust(t, done, "Tarde", line(l1, 1, in(28))), 409, "payment-plan-not-open");
        assertThat(owed(member)).containsExactly("1 1500 0 pending", "2 1000 0 pending");
        assertThat(ok(get(PLANS, t)).path("plans")).isEmpty();
    }

    @Test
    void a_new_sibling_lowers_what_is_still_to_come_and_nothing_else() throws Exception {
        Group g = paying(1);
        discount(g, 10, 25);
        Family f = g.families().get(0);
        String t = treasurer(g);
        UUID fee = Ids.newId();
        ok(submit("POST", FEES, t, fee(fee, "Cuota de ronda", 12000, null, true, in(0), in(10), in(30), in(60))));
        assertThat(owed(f.stays())).containsExactly("1 2700 300 pending", "2 2700 300 pending", "3 2700 300 pending", "4 2700 300 pending");
        String mother = mother(g, 0);
        List<UUID> mine = new ArrayList<>();
        overview(mother).path("toPay").forEach(p -> {
            if (p.path("member").path("id").asString().equals(f.stays().toString())) {
                mine.add(id(p));
            }
        });
        ok(verify(t, mine.get(1), proof(mother, mine.get(1))));
        goTo(in(5), MADRID);
        t = treasurer(g);
        UUID member = joins(g, f.mother().person());
        // Overdue and paid as they were; from today on, the one for three.
        assertThat(owed(f.stays())).containsExactly("1 2700 300 pending", "2 2700 300 paid", "3 2250 750 pending", "4 2250 750 pending");
        assertThat(planOf(g, member).path("siblings").asInt()).isEqualTo(2);
        assertThat(planOf(g, member).path("lines").get(0).path("amountCents").asInt()).isEqualTo(2250);

        goTo(in(1), MADRID);
        t = treasurer(g);
        // It leaves: it owes nothing more and its plan is gone. The others keep their price.
        ok(submit("POST", "/v1/kraal/members/" + member + "/withdrawal", session(g.secretary(), g.id()),
                "{\"id\":\"" + Ids.newId() + "\",\"lastDay\":\"" + in(-1) + "\"}"));
        events();
        ok(submit("POST", "/v1/kraal/members/" + f.moves() + "/withdrawal", session(g.secretary(), g.id()),
                "{\"id\":\"" + Ids.newId() + "\",\"lastDay\":\"" + in(-1) + "\"}"));
        events();
        assertThat(ok(get(PLANS, t)).path("plans")).isEmpty();
        assertThat(owed(f.moves())).allSatisfy(p -> assertThat(p).endsWith("cancelled"));
        assertThat(owed(f.stays())).contains("3 2250 750 pending");
    }

    @Test
    void many_members_at_once() throws Exception {
        Group g = paying(60);
        long start = System.nanoTime();
        ok(submit("POST", FEES, treasurer(g), fee(Ids.newId(), "Cuota de ronda", 10000, null, true, in(1), in(30), in(60))));
        assertThat((System.nanoTime() - start) / 1_000_000).as("milliseconds").isLessThan(5000);
        assertThat(all("select count(*) || ' ' || count(distinct reference) from treasury.payment where tenant_id = '" + g.id() + "'"))
                .containsExactly("360 360");
    }
}
