package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.id.Ids;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Package 17, second part: what came in and what was spent, without knowing what there is in the bank. Made-up data. */
class LedgerTest extends PaymentFlowTest {

    private static final String LEDGER = "/v1/kraal/ledger";

    private HttpResponse<String> write(String token, UUID id, String kind, String concept, int cents, LocalDate day, UUID source) throws Exception {
        return submit("POST", LEDGER + "/movements", token, "{\"id\":\"" + id + "\",\"kind\":\"" + kind + "\",\"concept\":\"" + concept
                + "\",\"amountCents\":" + cents + ",\"date\":\"" + day + "\"" + (source == null ? "" : ",\"sourceId\":\"" + source + "\"") + "}");
    }

    private HttpResponse<String> voided(String token, UUID id, String reason) throws Exception {
        return submit("POST", LEDGER + "/movements/" + id + "/void", token, "{\"reason\":\"" + reason + "\"}");
    }

    private JsonNode paid(Group g, UUID payment) throws Exception {
        return ok(submit("POST", GROUP + "/by-hand", treasurer(g), "{\"id\":\"" + Ids.newId() + "\",\"paymentIds\":[\"" + payment
                + "\"],\"method\":\"cash\",\"receivedOn\":\"" + in(0) + "\"}"));
    }

    private static UUID paymentOf(UUID member) throws Exception {
        return UUID.fromString(stored("select id from treasury.payment where member_id = '" + member + "' and activity_id is not null"));
    }

    @Test
    void what_families_pay_counts_by_itself_and_the_rest_is_written_down() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        String mother = mother(g, 0);
        String t = treasurer(g);
        JsonNode camp = outing(g, "\"priceCents\":3000");
        UUID signup = id(only(ok(signUp(mother, id(camp), member))));
        events();
        UUID payment = paymentOf(member);
        UUID apart = asked(g, member, "Saco de dormir", 4000, in(3));
        JsonNode before = ok(get(LEDGER, t));
        assertThat(before.path("familiesCents").asInt()).as("asked for is not paid").isZero();
        assertThat(before.path("sources")).isEmpty();

        paid(g, payment);
        paid(g, apart);
        UUID bus = Ids.newId();
        JsonNode m = ok(write(t, bus, "expense", " Autobús ", 1200, in(-1), id(camp)));
        assertThat(ok(write(t, bus, "expense", "Autobús", 1200, in(-1), id(camp)))).as("sent twice").isEqualTo(m);
        problem(write(t, bus, "expense", "Autobús", 1300, in(-1), id(camp)), 409, "conflict");
        assertThat(m.path("concept").asString()).isEqualTo("Autobús");
        assertThat(m.path("source").path("title").asString()).isEqualTo("Salida a la sierra");
        ok(write(t, Ids.newId(), "income", "Subvención", 10000, in(0), null));

        JsonNode v = ok(get(LEDGER, t));
        assertThat(v.path("familiesCents").asInt()).isEqualTo(7000);
        assertThat(v.path("otherIncomeCents").asInt()).isEqualTo(10000);
        assertThat(v.path("expenseCents").asInt()).isEqualTo(1200);
        assertThat(v.path("resultCents").asInt()).isEqualTo(15800);
        assertThat(v.path("movements")).extracting(x -> x.path("concept").asString()).containsExactly("Subvención", "Autobús");
        assertThat(v.path("sources")).hasSize(2);
        JsonNode of = v.path("sources").get(0);
        assertThat(of.path("source").path("kind").asString()).isEqualTo("activity");
        assertThat(of.path("payments").asInt()).isEqualTo(1);
        assertThat(of.path("resultCents").asInt()).isEqualTo(1800);
        assertThat(v.path("sources").get(1).has("source")).as("what was asked of one family").isFalse();
        assertThat(v.path("sources").get(1).path("paidCents").asInt()).isEqualTo(4000);

        // A refund goes out when somebody says it was given back.
        ok(leave(mother, signup));
        events();
        assertThat(ok(get(LEDGER, t)).path("refundedCents").asInt()).isZero();
        ok(submit("POST", GROUP + "/" + payment + "/refund", t, "{\"outcome\":\"refunded\"}"));
        JsonNode after = ok(get(LEDGER, t));
        assertThat(after.path("refundedCents").asInt()).isEqualTo(3000);
        assertThat(after.path("resultCents").asInt()).isEqualTo(12800);
        // What was marked by mistake no longer counts.
        ok(submit("POST", GROUP + "/" + apart + "/undo", t, "{\"reason\":\"Me he equivocado\"}"));
        assertThat(ok(get(LEDGER, t)).path("familiesCents").asInt()).isEqualTo(3000);
    }

    @Test
    void a_voided_movement_stays_but_does_not_count() throws Exception {
        Group g = paying(1);
        String t = treasurer(g);
        UUID id = Ids.newId();
        ok(write(t, id, "expense", "Pinturas", 900, in(0), null));
        problem(voided(t, id, " "), 400, "invalid-request");
        JsonNode m = ok(voided(t, id, "Repetido"));
        assertThat(ok(voided(t, id, "Otra vez"))).isEqualTo(m);
        assertThat(m.path("voidReason").asString()).isEqualTo("Repetido");
        JsonNode v = ok(get(LEDGER, t));
        assertThat(v.path("expenseCents").asInt()).isZero();
        assertThat(v.path("movements")).hasSize(1);
        problem(voided(t, Ids.newId(), "No"), 404, "not-found");
    }

    @Test
    void what_makes_no_sense_is_not_written() throws Exception {
        Group g = paying(1);
        String t = treasurer(g);
        problem(write(t, Ids.newId(), "transfer", "Pinturas", 900, in(0), null), 400, "invalid-request");
        problem(write(t, Ids.newId(), "expense", " ", 900, in(0), null), 400, "invalid-request");
        problem(write(t, Ids.newId(), "expense", "x".repeat(101), 900, in(0), null), 400, "invalid-request");
        problem(write(t, Ids.newId(), "expense", "Pinturas", 0, in(0), null), 400, "invalid-request");
        problem(write(t, Ids.newId(), "expense", "Pinturas", 900, in(1), null), 400, "invalid-request");
        problem(write(t, Ids.newId(), "expense", "Pinturas", 900, in(0), Ids.newId()), 400, "invalid-request");
        problem(submit("POST", LEDGER + "/movements", t, "{\"id\":\"" + Ids.newId() + "\",\"kind\":\"expense\"}"), 400, "invalid-request");
        assertThat(ok(get(LEDGER, t)).path("movements")).isEmpty();
        JsonNode v = ok(get(LEDGER, t));
        assertThat(v.path("rounds")).hasSize(1);
        assertThat(ok(get(LEDGER + "?roundId=" + id(v.path("round")), t))).isEqualTo(v);
        problem(get(LEDGER + "?roundId=" + Ids.newId(), t), 404, "not-found");
    }

    @Test
    void only_whoever_handles_the_money_and_never_of_another_group() throws Exception {
        Group a = paying(1);
        Group b = paying(1);
        UUID id = Ids.newId();
        ok(write(treasurer(a), id, "expense", "Pinturas", 900, in(0), null));
        for (String who : List.of(session(a.secretary(), a.id()), session(a.cubsCoordinator(), a.id()))) {
            assertThat(get(LEDGER, who).statusCode()).isEqualTo(403);
            assertThat(write(who, Ids.newId(), "expense", "Pinturas", 900, in(0), null).statusCode()).isEqualTo(403);
            assertThat(voided(who, id, "No").statusCode()).isEqualTo(403);
        }
        assertThat(get(LEDGER, null).statusCode()).isEqualTo(401);
        assertThat(write(null, Ids.newId(), "expense", "Pinturas", 900, in(0), null).statusCode()).isEqualTo(401);
        assertThat(voided(null, id, "No").statusCode()).isEqualTo(401);
        String other = treasurer(b);
        assertThat(ok(get(LEDGER, other)).path("movements")).isEmpty();
        problem(get(LEDGER + "?roundId=" + id(ok(get(LEDGER, treasurer(a))).path("round")), other), 404, "not-found");
        problem(voided(other, id, "No"), 404, "not-found");
        problem(write(other, id, "expense", "Pinturas", 900, in(0), null), 409, "conflict");
        assertThat(ok(get(LEDGER, treasurer(a))).path("expenseCents").asInt()).isEqualTo(900);
        ok(get(LEDGER, session(a.coordinator(), a.id())));
    }
}
