package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SyntheticGroups.Family;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.id.Ids;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Package 15, second part: the group opens a form, and whoever orders something owes it. Made-up data. */
class OrdersTest extends PaymentFlowTest {

    private static final String FORMS = "/v1/kraal/order-forms";
    private static final String MY_FORMS = "/v1/family/order-forms";
    private static final String MY_ORDERS = "/v1/family/orders";

    private final UUID hoodie = Ids.newId();
    private final UUID scarf = Ids.newId();

    private String item(UUID id, String name, int cents, String sizes) {
        return "{\"id\":\"" + id + "\",\"name\":\"" + name + "\",\"priceCents\":" + cents + ",\"sizes\":[" + sizes + "]}";
    }

    private String items(int hoodieCents) {
        return item(hoodie, "Polar", hoodieCents, "\"S\",\"M\",\"L\"") + "," + item(scarf, "Pañoleta", 600, "");
    }

    /** @param first "id":"…" or "version":n */
    private static String form(String first, String sections, LocalDate orderBy, LocalDate payBy, String items) {
        return "{" + first + ",\"title\":\"Uniforme\",\"allSections\":" + sections.isEmpty() + ",\"sectionIds\":[" + sections + "],\"orderBy\":\"" + orderBy
                + "\",\"payBy\":\"" + payBy + "\",\"items\":[" + items + "]}";
    }

    private HttpResponse<String> create(String token, UUID id, String sections) throws Exception {
        return submit("POST", FORMS, token, form("\"id\":\"" + id + "\"", sections, in(10), in(20), items(2500)));
    }

    private UUID opened(Group g) throws Exception {
        UUID id = Ids.newId();
        ok(create(treasurer(g), id, ""));
        return id;
    }

    private HttpResponse<String> change(String token, UUID form, long version, LocalDate orderBy, LocalDate payBy, String items) throws Exception {
        return submit("PUT", FORMS + "/" + form, token, form("\"version\":" + version, "", orderBy, payBy, items));
    }

    private static String line(UUID item, String size, int quantity) {
        return "{\"itemId\":\"" + item + "\"" + (size == null ? "" : ",\"size\":\"" + size + "\"") + ",\"quantity\":" + quantity + "}";
    }

    private HttpResponse<String> place(String token, UUID form, UUID order, UUID member, int total, String lines) throws Exception {
        return app("POST", MY_FORMS + "/" + form + "/orders", token,
                "{\"id\":\"" + order + "\",\"memberId\":\"" + member + "\",\"lines\":[" + lines + "],\"totalCents\":" + total + "}");
    }

    /** One hoodie, M. */
    private UUID ordered(String token, UUID form, UUID member) throws Exception {
        UUID id = Ids.newId();
        ok(place(token, form, id, member, 2500, line(hoodie, "M", 1)));
        return id;
    }

    private HttpResponse<String> changeOrder(String token, UUID order, long version, int total, String lines) throws Exception {
        return app("PUT", MY_ORDERS + "/" + order, token, "{\"version\":" + version + ",\"lines\":[" + lines + "],\"totalCents\":" + total + "}");
    }

    private HttpResponse<String> cancelOrder(String token, UUID order) throws Exception {
        return app("POST", MY_ORDERS + "/" + order + "/cancel", token, null);
    }

    private static JsonNode orderOf(JsonNode form, UUID member) {
        return form.path("members").valueStream().filter(m -> m.path("member").path("id").asString().equals(member.toString())).findFirst().orElseThrow()
                .path("order");
    }

    private static JsonNode find(JsonNode orders, UUID id) {
        return orders.path("orders").valueStream().filter(o -> id(o).equals(id)).findFirst().orElseThrow();
    }

    private static UUID paymentOf(UUID order) throws Exception {
        return UUID.fromString(all("select id::text from treasury.payment where order_id = '" + order + "'").getFirst());
    }

    // --- The family ----------------------------------------------------------------------------------------------

    @Test
    void only_whoever_orders_owes_and_it_is_paid_like_anything_else() throws Exception {
        Group g = paying(2);
        Family f = g.families().get(0);
        UUID form = opened(g);
        String mother = mother(g, 0);
        assertThat(all("select id::text from treasury.payment where tenant_id = '" + g.id() + "'")).as("nobody owes for a form").isEmpty();

        JsonNode mine = ok(app("GET", MY_FORMS, mother, null)).path("forms");
        assertThat(mine).hasSize(1);
        assertThat(mine.get(0).path("open").asBoolean()).isTrue();
        assertThat(mine.get(0).path("members")).hasSize(2).allSatisfy(m -> assertThat(m.has("order")).isFalse());
        assertThat(mine.get(0).path("items").get(0).path("sizes")).hasSize(3);

        UUID order = Ids.newId();
        String two = line(hoodie, "M", 1) + "," + line(scarf, null, 2);
        JsonNode after = ok(place(mother, form, order, f.stays(), 3700, two));
        assertThat(ok(place(mother, form, order, f.stays(), 3700, two))).as("sent twice").isEqualTo(after);
        JsonNode o = orderOf(after, f.stays());
        assertThat(o.path("canChange").asBoolean()).isTrue();
        UUID payment = UUID.fromString(o.path("paymentId").asString());
        JsonNode p = mine(mother, payment);
        assertThat(p.path("payment").path("kind").asString()).isEqualTo("order");
        assertThat(p.path("payment").path("amountCents").asInt()).isEqualTo(3700);
        assertThat(p.path("payment").path("dueDate").asString()).isEqualTo(in(20).toString());
        assertThat(p.path("payment").path("orderFormId").asString()).isEqualTo(form.toString());
        assertThat(all("select member_id::text from treasury.payment where tenant_id = '" + g.id() + "'")).containsExactly(f.stays().toString());

        String t = treasurer(g);
        ok(verify(t, payment, proof(mother, payment)));
        assertThat(orderOf(ok(app("GET", MY_FORMS + "/" + form, mother, null)), f.stays()).path("paymentStatus").asString()).isEqualTo("paid");
        assertThat(mine(mother, payment).has("receipt")).isTrue();
        JsonNode d = ok(get(FORMS + "/" + form, t));
        assertThat(d.path("form").path("orders").asInt()).isEqualTo(1);
        assertThat(d.path("form").path("askedCents").asInt()).isEqualTo(3700);
        assertThat(d.path("form").path("paidCents").asInt()).isEqualTo(3700);
        assertThat(d.path("units")).hasSize(2);
        assertThat(d.path("units").get(0).path("size").asString()).isEqualTo("M");
        assertThat(d.path("units").get(1).path("quantity").asInt()).isEqualTo(2);
        assertThat(d.path("units").get(1).path("paid").asInt()).isEqualTo(2);
        assertThat(ok(get(GROUP + "/" + payment, t)).path("orderFormId").asString()).isEqualTo(form.toString());
    }

    @Test
    void an_order_changes_until_its_proof_is_sent() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        UUID form = opened(g);
        String mother = mother(g, 0);
        UUID order = ordered(mother, form, member);
        UUID payment = paymentOf(order);

        JsonNode o = orderOf(ok(changeOrder(mother, order, 1, 5000, line(hoodie, "L", 2))), member);
        assertThat(o.path("version").asInt()).isEqualTo(2);
        assertThat(o.path("lines")).hasSize(1);
        assertThat(o.path("lines").get(0).path("size").asString()).isEqualTo("L");
        assertThat(mine(mother, payment).path("payment").path("amountCents").asInt()).isEqualTo(5000);
        problem(changeOrder(mother, order, 1, 2500, line(hoodie, "M", 1)), 409, "order-changed");
        problem(changeOrder(mother, order, 2, 1, line(hoodie, "M", 1)), 409, "order-form-changed");
        problem(changeOrder(mother, order, 2, 2500, line(hoodie, "XL", 1)), 409, "order-form-changed");
        problem(changeOrder(mother, order, 2, 2500, ""), 400, "invalid-request");

        UUID proof = proof(mother, payment);
        problem(changeOrder(mother, order, 2, 2500, line(hoodie, "M", 1)), 409, "order-not-editable");
        problem(cancelOrder(mother, order), 409, "order-not-editable");
        assertThat(orderOf(ok(app("GET", MY_FORMS + "/" + form, mother, null)), member).path("canChange").asBoolean()).isFalse();
        // Somebody transferred something: what to do is for the treasury to say.
        ok(reject(treasurer(g), payment, proof));
        problem(changeOrder(mother, order, 2, 2500, line(hoodie, "M", 1)), 409, "order-not-editable");
    }

    @Test
    void ordering_nothing_in_the_end_owes_nothing_and_another_can_be_placed() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        UUID form = opened(g);
        String mother = mother(g, 0);
        UUID order = ordered(mother, form, member);
        problem(place(mother, form, Ids.newId(), member, 600, line(scarf, null, 1)), 409, "order-exists");
        JsonNode after = ok(cancelOrder(mother, order));
        assertThat(ok(cancelOrder(mother, order))).isEqualTo(after);
        assertThat(after.path("members").get(0).has("order")).isFalse();
        assertThat(owed(member)).containsExactly("0 2500 0 cancelled");
        problem(changeOrder(mother, order, 2, 2500, line(hoodie, "M", 1)), 409, "order-not-editable");
        UUID another = ordered(mother, form, member);
        assertThat(another).isNotEqualTo(order);
        assertThat(overview(mother).path("toPay")).hasSize(1);
        // Sent again after all that: it does not come back.
        ok(place(mother, form, order, member, 2500, line(hoodie, "M", 1)));
        assertThat(overview(mother).path("toPay")).hasSize(1);
    }

    @Test
    void it_closes_by_itself_after_the_last_day() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        UUID form = opened(g);
        UUID order = ordered(mother(g, 0), form, member);
        UUID brother = g.families().get(0).moves();
        goTo(in(10), MADRID);
        String mother = mother(g, 0);
        ok(changeOrder(mother, order, 1, 600, line(scarf, null, 1)));
        goTo(in(1), MADRID);
        mother = mother(g, 0);
        problem(changeOrder(mother, order, 2, 1200, line(scarf, null, 2)), 409, "order-form-closed");
        problem(cancelOrder(mother, order), 409, "order-form-closed");
        problem(place(mother, form, Ids.newId(), brother, 600, line(scarf, null, 1)), 409, "order-form-closed");
        JsonNode mine = ok(app("GET", MY_FORMS, mother, null)).path("forms");
        assertThat(mine).as("still there for whoever ordered").hasSize(1);
        assertThat(mine.get(0).path("open").asBoolean()).isFalse();
        assertThat(mine.get(0).path("members")).hasSize(1);
        // The group gives two days more, and it can be paid late.
        ok(change(treasurer(g), form, 1, in(2), in(9), items(2500)));
        ok(changeOrder(mother, order, 2, 1200, line(scarf, null, 2)));
    }

    // --- The group -----------------------------------------------------------------------------------------------

    @Test
    void changing_the_form_keeps_what_was_ordered() throws Exception {
        Group g = paying(1);
        Family f = g.families().get(0);
        UUID form = opened(g);
        String mother = mother(g, 0);
        String t = treasurer(g);
        UUID order = ordered(mother, form, f.stays());
        UUID payment = paymentOf(order);

        ok(change(t, form, 1, in(12), in(30), items(3000)));
        problem(change(t, form, 1, in(12), in(30), items(3000)), 409, "order-form-changed");
        JsonNode p = mine(mother, payment).path("payment");
        assertThat(p.path("amountCents").asInt()).isEqualTo(2500);
        assertThat(p.path("dueDate").asString()).isEqualTo(in(30).toString());
        problem(place(mother, form, Ids.newId(), f.moves(), 2500, line(hoodie, "M", 1)), 409, "order-form-changed");
        // The same item at its price, and a new one at today's.
        ok(changeOrder(mother, order, 1, 5600, line(hoodie, "M", 2) + "," + line(scarf, null, 1)));
        // Without the hoodie: what was ordered can stay, and is still counted.
        ok(change(t, form, 2, in(12), in(30), item(scarf, "Pañoleta", 600, "")));
        ok(changeOrder(mother, order, 2, 2500, line(hoodie, "M", 1)));
        JsonNode units = ok(get(FORMS + "/" + form, t)).path("units");
        assertThat(units).hasSize(1);
        assertThat(units.get(0).path("name").asString()).isEqualTo("Polar");
    }

    @Test
    void what_is_wrong_in_a_form() throws Exception {
        Group without = group(1);
        problem(create(treasurer(without), Ids.newId(), ""), 409, "group-account-missing");
        Group g = paying(1);
        String t = treasurer(g);
        UUID id = Ids.newId();
        JsonNode created = ok(create(t, id, ""));
        assertThat(ok(create(t, id, ""))).isEqualTo(created);
        String same = "\"id\":\"" + id + "\"";
        problem(submit("POST", FORMS, t, form(same, "", in(10), in(20), items(9900))), 409, "conflict");
        String other = "\"id\":\"" + Ids.newId() + "\"";
        problem(submit("POST", FORMS, t, form(other, "", in(-1), in(20), items(2500))), 400, "invalid-request");
        problem(submit("POST", FORMS, t, form(other, "", in(10), in(9), items(2500))), 400, "invalid-request");
        problem(submit("POST", FORMS, t, form(other, "", in(10), in(20), "")), 400, "invalid-request");
        problem(submit("POST", FORMS, t, form(other, "\"" + Ids.newId() + "\"", in(10), in(20), items(2500))), 400, "invalid-request");
        problem(submit("POST", FORMS + "/" + id + "/close", t, "{\"cancel\":\"some\"}"), 400, "invalid-request");
    }

    @Test
    void it_can_be_for_some_sections_only() throws Exception {
        Group g = paying(1);
        UUID form = Ids.newId();
        ok(create(treasurer(g), form, "\"" + g.cubs() + "\""));
        String mother = mother(g, 0);
        Family f = g.families().get(0);
        assertThat(ok(app("GET", MY_FORMS, mother, null)).path("forms").get(0).path("members")).as("both are cubs").hasSize(2);
        UUID order = ordered(mother, form, f.stays());
        ok(submit("PUT", FORMS + "/" + form, treasurer(g), form("\"version\":1", "\"" + g.troop() + "\"", in(10), in(20), items(2500))));
        problem(place(mother, form, Ids.newId(), f.moves(), 600, line(scarf, null, 1)), 404, "not-found");
        JsonNode mine = ok(app("GET", MY_FORMS + "/" + form, mother, null));
        assertThat(mine.path("members")).as("only whoever had already ordered").hasSize(1);
        assertThat(id(orderOf(mine, f.stays()))).isEqualTo(order);
        // Cancelling it, there is nothing left to see, but it is told.
        assertThat(ok(cancelOrder(mother, order)).path("members")).hasSize(1).allSatisfy(m -> assertThat(m.has("order")).isFalse());
        assertThat(ok(app("GET", MY_FORMS, mother, null)).path("forms")).isEmpty();
    }

    @Test
    void handing_over_and_cancelling() throws Exception {
        Group g = paying(3);
        UUID form = opened(g);
        String t = treasurer(g);
        List<UUID> orders = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            orders.add(ordered(mother(g, i), form, g.families().get(i).stays()));
        }
        UUID paid = paymentOf(orders.get(0));
        ok(verify(t, paid, proof(mother(g, 0), paid)));
        String deliveries = FORMS + "/" + form + "/deliveries";
        JsonNode after = ok(submit("POST", deliveries, t, "{\"orderIds\":[\"" + orders.get(0) + "\",\"" + orders.get(1) + "\"],\"delivered\":true}"));
        assertThat(after.path("orders")).hasSize(3);
        assertThat(find(after, orders.get(0)).path("status").asString()).isEqualTo("delivered");
        assertThat(orderOf(ok(app("GET", MY_FORMS + "/" + form, mother(g, 0), null)), g.families().get(0).stays()).path("delivered").asBoolean()).isTrue();
        problem(submit("POST", "/v1/kraal/orders/" + orders.get(0) + "/cancel", t, null), 409, "order-not-editable");
        problem(submit("POST", deliveries, t, "{\"orderIds\":[\"" + orders.get(2) + "\",\"" + Ids.newId() + "\"],\"delivered\":true}"), 404, "not-found");
        assertThat(find(ok(get(FORMS + "/" + form + "/orders", t)), orders.get(2)).path("status").asString()).as("all or none").isEqualTo("placed");
        // Not handed over in the end; now it can be cancelled, and there is something to refund.
        ok(submit("POST", deliveries, t, "{\"orderIds\":[\"" + orders.get(0) + "\"],\"delivered\":false}"));
        JsonNode cancelled = ok(submit("POST", "/v1/kraal/orders/" + orders.get(0) + "/cancel", t, null));
        assertThat(ok(submit("POST", "/v1/kraal/orders/" + orders.get(0) + "/cancel", t, null))).isEqualTo(cancelled);
        assertThat(id(cancelled.path("orders").get(2))).as("the cancelled ones last").isEqualTo(orders.get(0));
        assertThat(forTreasury(g, paid).path("payment").path("refund").path("reason").asString()).isEqualTo("order-cancelled");
        ok(submit("POST", GROUP + "/" + paid + "/refund", t, "{\"outcome\":\"refunded\"}"));
        assertThat(ok(get(FORMS + "/" + form, t)).path("form").path("orders").asInt()).isEqualTo(2);
    }

    @Test
    void a_proof_on_its_way_of_a_cancelled_order_is_left_to_be_refunded() throws Exception {
        Group g = paying(1);
        UUID form = opened(g);
        String mother = mother(g, 0);
        String t = treasurer(g);
        UUID order = ordered(mother, form, g.families().get(0).stays());
        UUID payment = paymentOf(order);
        UUID proof = proof(mother, payment);
        ok(submit("POST", "/v1/kraal/orders/" + order + "/cancel", t, null));
        assertThat(ok(verify(t, payment, proof)).path("payment").path("refund").path("reason").asString()).isEqualTo("order-cancelled");
    }

    @Test
    void closing_can_cancel_what_nobody_paid() throws Exception {
        Group g = paying(3);
        UUID form = opened(g);
        String t = treasurer(g);
        List<UUID> p = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            p.add(paymentOf(ordered(mother(g, i), form, g.families().get(i).stays())));
        }
        ok(verify(t, p.get(0), proof(mother(g, 0), p.get(0))));
        proof(mother(g, 1), p.get(1));
        ok(submit("POST", FORMS + "/" + form + "/close", t, "{\"cancel\":\"none\"}"));
        problem(place(mother(g, 0), form, Ids.newId(), g.families().get(0).moves(), 600, line(scarf, null, 1)), 409, "order-form-closed");
        problem(change(t, form, 2, in(10), in(20), items(2500)), 409, "order-form-closed");
        JsonNode closed = ok(submit("POST", FORMS + "/" + form + "/close", t, "{\"cancel\":\"unpaid\"}"));
        assertThat(closed.path("form").path("status").asString()).isEqualTo("closed");
        assertThat(closed.path("form").path("orders").asInt()).isEqualTo(2);
        assertThat(paymentStatus(forTreasury(g, p.get(0)))).isEqualTo("paid");
        assertThat(paymentStatus(forTreasury(g, p.get(1)))).isEqualTo("in-review");
        assertThat(paymentStatus(forTreasury(g, p.get(2)))).isEqualTo("cancelled");
        ok(submit("POST", FORMS + "/" + form + "/close", t, "{\"cancel\":\"all\"}"));
        assertThat(forTreasury(g, p.get(0)).path("payment").path("refund").path("reason").asString()).isEqualTo("order-cancelled");
    }

    @Test
    void whoever_leaves_the_group_no_longer_owes_what_they_ordered() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        UUID form = opened(g);
        UUID order = ordered(mother(g, 0), form, member);
        goTo(in(1), MADRID);
        ok(submit("POST", "/v1/kraal/members/" + member + "/withdrawal", session(g.secretary(), g.id()),
                "{\"id\":\"" + Ids.newId() + "\",\"lastDay\":\"" + in(-1) + "\"}"));
        events();
        String t = treasurer(g);
        assertThat(all("select status || ' ' || cancelled_by from treasury.member_order where id = '" + order + "'"))
                .containsExactly("cancelled system");
        assertThat(ok(get(FORMS + "/" + form, t)).path("form").path("orders").asInt()).isZero();
        assertThat(owed(member)).containsExactly("0 2500 0 cancelled");
    }

    @Test
    void two_guardians_at_once_place_one_order() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        UUID form = opened(g);
        String mother = mother(g, 0);
        List<Callable<Integer>> both = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            both.add(() -> place(mother, form, Ids.newId(), member, 2500, line(hoodie, "M", 1)).statusCode());
        }
        try (ExecutorService all = Executors.newFixedThreadPool(6)) {
            List<Integer> r = new ArrayList<>();
            for (var x : all.invokeAll(both)) {
                r.add(x.get());
            }
            assertThat(r).containsOnlyOnce(200).containsOnly(200, 409);
        }
        assertThat(owed(member)).containsExactly("0 2500 0 pending");
    }

    // --- Who can ------------------------------------------------------------------------------------------------

    @Test
    void only_whoever_may_pay_orders_and_only_the_treasury_manages() throws Exception {
        Group a = paying(2);
        Group b = paying(1);
        UUID form = opened(a);
        UUID member = a.families().get(0).stays();
        String mother = mother(a, 0);
        UUID order = ordered(mother, form, member);
        String choice = line(hoodie, "M", 1);

        // Another family of the group, and another group: they are not told that it exists.
        String neighbour = mother(a, 1);
        String stranger = mother(b, 0);
        for (String who : List.of(neighbour, stranger)) {
            assertThat(place(who, form, Ids.newId(), member, 2500, choice).statusCode()).isEqualTo(404);
            problem(changeOrder(who, order, 1, 2500, choice), 404, "not-found");
            problem(cancelOrder(who, order), 404, "not-found");
        }
        problem(app("GET", MY_FORMS + "/" + form, stranger, null), 404, "not-found");
        assertThat(ok(app("GET", MY_FORMS, stranger, null)).path("forms")).isEmpty();
        assertThat(ok(app("GET", MY_FORMS + "/" + form, neighbour, null)).path("members")).allSatisfy(m -> assertThat(m.has("order")).isFalse());

        String[][] kraal = {{"GET", "", null}, {"GET", "/" + form, null}, {"GET", "/" + form + "/orders", null},
                {"POST", "", form("\"id\":\"" + Ids.newId() + "\"", "", in(10), in(20), items(2500))},
                {"PUT", "/" + form, form("\"version\":1", "", in(10), in(20), items(2500))}, {"POST", "/" + form + "/close", "{\"cancel\":\"all\"}"},
                {"POST", "/" + form + "/deliveries", "{\"orderIds\":[\"" + order + "\"],\"delivered\":true}"}};
        String secretary = session(a.secretary(), a.id());
        String others = treasurer(b);
        for (String[] k : kraal) {
            assertThat(submit(k[0], FORMS + k[1], secretary, k[2]).statusCode()).as(k[0] + k[1]).isEqualTo(403);
            assertThat(submit(k[0], FORMS + k[1], null, k[2]).statusCode()).as(k[0] + k[1]).isEqualTo(401);
            if (!k[1].isEmpty()) {
                problem(submit(k[0], FORMS + k[1], others, k[2]), 404, "not-found");
            }
        }
        assertThat(submit("POST", "/v1/kraal/orders/" + order + "/cancel", secretary, null).statusCode()).isEqualTo(403);
        assertThat(submit("POST", "/v1/kraal/orders/" + order + "/cancel", null, null).statusCode()).isEqualTo(401);
        problem(submit("POST", "/v1/kraal/orders/" + order + "/cancel", others, null), 404, "not-found");
        assertThat(ok(get(FORMS, others)).path("forms")).isEmpty();
        for (String[] f : new String[][] {{"GET", MY_FORMS}, {"GET", MY_FORMS + "/" + form}, {"POST", MY_FORMS + "/" + form + "/orders"},
                {"PUT", MY_ORDERS + "/" + order}, {"POST", MY_ORDERS + "/" + order + "/cancel"}}) {
            assertThat(app(f[0], f[1], null, f[0].equals("GET") ? null : "{}").statusCode()).as(f[1]).isEqualTo(401);
        }

        // Without the right to pay.
        withoutRight(a, 0, member, "pay");
        problem(cancelOrder(mother, order), 403, "missing-right");
        problem(changeOrder(mother, order, 1, 2500, choice), 403, "missing-right");
        assertThat(all("select status from treasury.member_order where id = '" + order + "'")).containsExactly("placed");
    }
}
