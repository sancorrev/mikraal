package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SyntheticGroups.Family;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.id.Ids;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Package 13, second part: what signing up for an activity costs, and what happens to it when the signup or the activity changes. */
class ActivityPaymentsTest extends PaymentFlowTest {

    private static UUID paymentOf(UUID member) throws Exception {
        return UUID.fromString(stored("select id from treasury.payment where member_id = '" + member + "' order by created_at desc limit 1"));
    }

    private static List<String> reasons(UUID payment) throws Exception {
        return all("select coalesce(reason, '-') from treasury.payment_transition where payment_id = '" + payment + "' order by occurred_at, id");
    }

    private JsonNode charge(Group g, UUID activity, int price) throws Exception {
        String c = coordinator(g);
        long version = ok(get(KRAAL + "/" + activity, c)).path("version").asLong();
        JsonNode r = ok(edit(c, activity, version, outing("Salida a la sierra", forSection(g.cubs()), dates(in(20), in(21)),
                "\"until\":\"" + in(10) + "\"" + (price == 0 ? "" : ",\"priceCents\":" + price))));
        events();
        return r;
    }

    @Test
    void signing_up_asks_for_the_price_once_and_paying_it_completes_the_signup() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        String mother = mother(g, 0);
        JsonNode a = outing(g, "\"priceCents\":3000");
        UUID signup = id(only(ok(signUp(mother, id(a), member))));
        events();
        // The same thing told again changes nothing.
        forge(g, "activities", "activities.signup-accepted.v1", events(g, "signup-accepted.v1").get(0));
        events();
        assertThat(owed(member)).containsExactly("0 3000 0 pending");
        UUID id = paymentOf(member);
        JsonNode d = mine(mother, id);
        assertThat(d.path("payment").path("title").asString()).isEqualTo("Salida a la sierra");
        assertThat(d.path("payment").path("dueDate").asString()).isEqualTo(in(10).toString());
        assertThat(mine(mother, id(a), member).path("complete").asBoolean()).isFalse();

        ok(verify(treasurer(g), id, proof(mother, id)));
        events();
        assertThat(mine(mother, id(a), member).path("complete").asBoolean()).isTrue();

        // Paid, and it leaves: the group owes it, until somebody says what was done.
        ok(leave(mother, signup));
        events();
        assertThat(treasuryEvents(g, "refund-due")).hasSize(1);
        String t = treasurer(g);
        assertThat(ok(get("/v1/kraal/payments-summary", t)).path("refundsDue").asInt()).isEqualTo(1);
        assertThat(ok(get(GROUP + "?status=refund-due", t)).path("payments")).hasSize(1);
        problem(submit("POST", GROUP + "/" + id + "/refund", t, "{\"outcome\":\"later\"}"), 400, "invalid-request");
        JsonNode r = ok(submit("POST", GROUP + "/" + id + "/refund", t, "{\"outcome\":\"refunded\"}"));
        assertThat(r.path("payment").path("refund").path("outcome").asString()).isEqualTo("refunded");
        assertThat(ok(submit("POST", GROUP + "/" + id + "/refund", t, "{\"outcome\":\"refunded\"}"))).isEqualTo(r);
        problem(submit("POST", GROUP + "/" + id + "/refund", t, "{\"outcome\":\"not-refunded\"}"), 409, "refund-not-due");
        assertThat(ok(get("/v1/kraal/payments-summary", t)).path("refundsDue").asInt()).isZero();
        assertThat(paymentStatus(mine(mother, id))).as("its receipt is still good").isEqualTo("paid");
    }

    @Test
    void cancelling_the_activity_leaves_each_payment_where_it_should() throws Exception {
        Group g = paying(2);
        JsonNode a = outing(g, "\"priceCents\":3000");
        Family first = g.families().get(0);
        Family second = g.families().get(1);
        String one = mother(g, 0);
        String two = mother(g, 1);
        ok(signUp(one, id(a), first.stays()));
        ok(signUp(one, id(a), first.moves()));
        ok(signUp(two, id(a), second.stays()));
        ok(signUp(two, id(a), second.moves()));
        events();
        String t = treasurer(g);
        UUID pending = paymentOf(first.stays());
        UUID paid = paymentOf(first.moves());
        UUID toReject = paymentOf(second.stays());
        UUID toVerify = paymentOf(second.moves());
        ok(verify(t, paid, proof(one, paid)));
        UUID bad = proof(two, toReject);
        UUID good = proof(two, toVerify);

        ok(cancel(coordinator(g), id(a)));
        events();
        assertThat(owed(first.stays())).containsExactly("0 3000 0 cancelled");
        assertThat(reasons(pending)).last().isEqualTo("activity-cancelled");
        assertThat(paymentStatus(forTreasury(g, paid))).isEqualTo("paid");
        assertThat(forTreasury(g, paid).path("payment").path("refund").path("reason").asString()).isEqualTo("activity-cancelled");
        // Someone has to look at what was already sent.
        assertThat(paymentStatus(forTreasury(g, toReject))).isEqualTo("in-review");
        assertThat(paymentStatus(ok(reject(t, toReject, bad)))).isEqualTo("cancelled");
        assertThat(ok(verify(t, toVerify, good)).path("payment").path("refund").path("reason").asString()).isEqualTo("activity-cancelled");
        assertThat(treasuryEvents(g, "refund-due")).hasSize(2);
    }

    @Test
    void changing_the_price_only_changes_what_nobody_sent() throws Exception {
        Group g = paying(2);
        JsonNode a = outing(g, "\"priceCents\":3000");
        UUID member = g.families().get(0).stays();
        UUID sent = g.families().get(1).stays();
        ok(signUp(mother(g, 0), id(a), member));
        ok(signUp(mother(g, 1), id(a), sent));
        events();
        proof(mother(g, 1), paymentOf(sent));
        UUID first = paymentOf(member);
        String reference = mine(mother(g, 0), first).path("reference").asString();

        charge(g, id(a), 2500);
        assertThat(owed(member)).containsExactly("0 2500 0 pending");
        assertThat(mine(mother(g, 0), first).path("reference").asString()).isEqualTo(reference);
        assertThat(owed(sent)).containsExactly("0 3000 0 in-review");
        charge(g, id(a), 0);
        assertThat(owed(member)).containsExactly("0 2500 0 cancelled");
        charge(g, id(a), 1000);
        assertThat(owed(member)).containsExactlyInAnyOrder("0 2500 0 cancelled", "0 1000 0 pending");
        assertThat(owed(sent)).containsExactly("0 3000 0 in-review");

        // What the treasury forgives stays forgiven, and the signup needs nothing else.
        ok(submit("POST", GROUP + "/" + paymentOf(member) + "/cancel", treasurer(g), null));
        events();
        assertThat(mine(mother(g, 0), id(a), member).path("complete").asBoolean()).isTrue();
        charge(g, id(a), 1500);
        assertThat(owed(member)).containsExactlyInAnyOrder("0 2500 0 cancelled", "0 1000 0 cancelled");
    }

    @Test
    void a_free_activity_asks_for_nothing_and_without_an_account_it_waits() throws Exception {
        Group g = group(1);
        UUID member = g.families().get(0).stays();
        String mother = mother(g, 0);
        ok(signUp(mother, id(outing(g, "")), member));
        events();
        assertThat(owed(member)).isEmpty();
        ok(signUp(mother, id(outing(g, "\"priceCents\":3000")), member));
        events();
        UUID id = paymentOf(member);
        assertThat(mine(mother, id).has("account")).isFalse();
        assertThat(mine(mother, id).path("canSend").asBoolean()).isFalse();
        problem(startProof(mother, id, Ids.newId(), "application/pdf", 10), 409, "group-account-missing");
    }

    @Test
    void without_a_last_day_to_sign_up_it_is_due_when_the_activity_starts() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        String mother = mother(g, 0);
        JsonNode a = published(g, outing("Raquetas", forSection(g.cubs()), dates(in(20), in(21)), "\"priceCents\":1500"));
        ok(signUp(mother, id(a), member));
        events();
        assertThat(mine(mother, paymentOf(member)).path("payment").path("dueDate").asString()).isEqualTo(in(20).toString());
    }

    @Test
    void an_event_of_another_group_changes_nothing() throws Exception {
        Group a = paying(1);
        Group b = paying(1);
        UUID member = a.families().get(0).stays();
        JsonNode activity = outing(a, "\"priceCents\":3000");
        UUID signup = id(only(ok(signUp(mother(a, 0), id(activity), member))));
        events();
        // Forged for the other group, with the ids of this one.
        for (String type : List.of("signup-cancelled", "signup-accepted", "activity-changed")) {
            forge(b, "activities", "activities." + type + ".v1", "{\"activityId\":\"" + id(activity) + "\",\"signupId\":\"" + signup
                    + "\",\"memberId\":\"" + member + "\",\"reason\":\"family\"}");
        }
        forge(b, "groups", "groups.person-withdrawn.v1", "{\"memberId\":\"" + member + "\"}");
        forge(b, "groups", "groups.member-registered.v1", "{\"memberId\":\"" + member + "\"}");
        events();
        assertThat(owed(member)).containsExactly("0 3000 0 pending");
        assertThat(all("select id::text from treasury.payment where tenant_id = '" + b.id() + "'")).isEmpty();
        assertThat(all("select id::text from treasury.payment_plan where tenant_id = '" + b.id() + "'")).isEmpty();
    }
}
