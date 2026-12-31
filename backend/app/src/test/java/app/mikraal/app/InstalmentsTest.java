package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SyntheticGroups.Family;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.id.Ids;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Package 15, first part: paying the next part or all that is left at once, of a fee and of an activity. Made-up data. */
class InstalmentsTest extends PaymentFlowTest {

    /** 195 euros in three parts, for the cubs. */
    private void fee(Group g) throws Exception {
        ok(submit("POST", "/v1/kraal/fees", treasurer(g), "{\"id\":\"" + Ids.newId() + "\",\"title\":\"Cuota de ronda\",\"amountCents\":19500,"
                + "\"allSections\":false,\"sectionIds\":[\"" + g.cubs() + "\"],\"dueDates\":[\"" + in(5) + "\",\"" + in(60) + "\",\"" + in(120)
                + "\"],\"siblingDiscount\":false}"));
    }

    private static List<UUID> partsOf(UUID member) throws Exception {
        return all("select id::text from treasury.payment where member_id = '" + member + "' and status <> 'cancelled' order by due_date, id").stream()
                .map(UUID::fromString).toList();
    }

    private HttpResponse<String> startAll(String token, UUID first, UUID proof, List<UUID> others) throws Exception {
        return app("POST", MINE + "/" + first + "/proofs", token, "{\"id\":\"" + proof + "\",\"mimeType\":\"application/pdf\",\"size\":"
                + transfer().length + ",\"alsoPays\":[" + others.stream().map(o -> "\"" + o + "\"").collect(Collectors.joining(",")) + "]}");
    }

    private UUID started(String token, UUID first, List<UUID> others) throws Exception {
        UUID proof = Ids.newId();
        upload(ok(startAll(token, first, proof, others)), transfer());
        return proof;
    }

    /** All that is left, as the app does it. */
    private UUID payAll(String token, UUID payment) throws Exception {
        JsonNode left = mine(token, payment).path("remaining");
        List<UUID> ids = left.path("payments").valueStream().map(PaymentFlowTest::id).toList();
        UUID first = UUID.fromString(left.path("paymentId").asString());
        UUID proof = started(token, first, ids.stream().filter(i -> !i.equals(first)).toList());
        ok(send(token, first, proof));
        return proof;
    }

    private String receipt(String path, String token) throws Exception {
        HttpResponse<byte[]> r = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path + "/receipt"))
                .header("Authorization", "Bearer " + token).header("Mikraal-App", "1.0.0").build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(r.statusCode()).isEqualTo(200);
        return new PDFTextStripper().getText(Loader.loadPDF(r.body()));
    }

    private static List<String> receipts(Group g) throws Exception {
        return all("select id::text from treasury.receipt where tenant_id = '" + g.id() + "'");
    }

    // --- A fee -------------------------------------------------------------------------------------------------

    @Test
    void a_fee_in_three_parts_paid_at_once_is_one_transfer_one_answer_and_one_receipt() throws Exception {
        Group g = paying(1);
        Family f = g.families().get(0);
        fee(g);
        String mother = mother(g, 0);
        List<UUID> parts = partsOf(f.stays());

        // The same from any of them, and always with the reference of the next one.
        for (UUID p : parts) {
            JsonNode left = mine(mother, p).path("remaining");
            assertThat(left.path("paymentId").asString()).isEqualTo(parts.get(0).toString());
            assertThat(left.path("amountCents").asInt()).isEqualTo(19500);
            assertThat(left.path("payments")).extracting(PaymentFlowTest::id).containsExactlyElementsOf(parts);
        }
        String reference = mine(mother, parts.get(0)).path("reference").asString();
        UUID proof = payAll(mother, parts.get(2));

        assertThat(owed(f.stays())).containsExactly("1 6500 0 in-review", "2 6500 0 in-review", "3 6500 0 in-review");
        assertThat(overview(mother).path("inReview")).hasSize(3).allSatisfy(p -> {
            assertThat(p.path("together").path("reference").asString()).isEqualTo(reference);
            assertThat(p.path("together").path("amountCents").asInt()).isEqualTo(19500);
        });
        // One thing to wait for in the family's home, and one to look at for the treasury.
        String home = ok(app("GET", "/v1/family/home", mother, null)).toString();
        assertThat(home.split("payment-in-review", -1)).hasSize(2);
        String t = treasurer(g);
        assertThat(ok(get("/v1/kraal/payments-summary", t)).path("inReview").asInt()).isEqualTo(1);
        JsonNode waiting = ok(get(GROUP + "?status=in-review", t)).path("payments");
        assertThat(waiting).hasSize(1);
        assertThat(id(waiting.get(0))).isEqualTo(parts.get(0));
        assertThat(waiting.get(0).path("together").path("payments").asInt()).isEqualTo(3);
        assertThat(ok(get(GROUP + "?memberId=" + f.stays(), t)).path("payments")).hasSize(3);

        JsonNode paid = ok(verify(t, parts.get(0), proof));
        assertThat(ok(verify(t, parts.get(0), proof))).isEqualTo(paid);
        assertThat(owed(f.stays())).containsExactly("1 6500 0 paid", "2 6500 0 paid", "3 6500 0 paid");
        assertThat(receipts(g)).hasSize(1);
        String number = paid.path("receipt").path("number").asString();
        for (UUID p : parts) {
            assertThat(mine(mother, p).path("receipt").path("number").asString()).isEqualTo(number);
            assertThat(receipt(MINE + "/" + p, mother)).contains(number, "195,00", reference, "plazos 1, 2, 3/3");
        }
        assertThat(receipt(GROUP + "/" + parts.get(1), t)).contains(number);
        events();
        assertThat(treasuryEvents(g, "payment-verified")).as("told once").hasSize(1);
        assertThat(treasuryEvents(g, "receipt-issued")).hasSize(1);
        assertThat(mine(mother, parts.get(0)).has("remaining")).isFalse();
        // The brother owes his own.
        assertThat(owed(f.moves())).allSatisfy(o -> assertThat(o).endsWith("pending"));
    }

    @Test
    void the_first_part_and_then_the_rest_add_up_to_the_fee() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        fee(g);
        String mother = mother(g, 0);
        String t = treasurer(g);
        List<UUID> parts = partsOf(member);
        ok(verify(t, parts.get(0), proof(mother, parts.get(0))));
        assertThat(mine(mother, parts.get(1)).path("remaining").path("amountCents").asInt()).isEqualTo(13000);
        assertThat(mine(mother, parts.get(1)).path("remaining").path("payments").get(0).path("instalment").path("position").asInt()).isEqualTo(2);
        UUID proof = payAll(mother, parts.get(1));
        // From any of them, the treasury answers for all.
        ok(verify(t, parts.get(2), proof));
        assertThat(receipts(g)).hasSize(2);
        assertThat(all("select sum(verified_cents)::text from treasury.payment where member_id = '" + member + "'")).containsExactly("19500");
        assertThat(receipt(MINE + "/" + parts.get(2), mother)).contains("130,00", "plazos 2, 3/3");
        assertThat(receipt(MINE + "/" + parts.get(0), mother)).contains("65,00", "plazo 1/3");
    }

    @Test
    void a_proof_that_is_not_good_leaves_each_part_as_it_was() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        fee(g);
        String mother = mother(g, 0);
        String t = treasurer(g);
        List<UUID> parts = partsOf(member);
        UUID proof = payAll(mother, parts.get(0));
        ok(reject(t, parts.get(0), proof));
        ok(reject(t, parts.get(1), proof));
        assertThat(owed(member)).containsExactly("1 6500 0 rejected", "2 6500 0 pending", "3 6500 0 pending");
        assertThat(all("select due_date::text from treasury.payment where member_id = '" + member + "' order by due_date"))
                .containsExactly(in(5).toString(), in(60).toString(), in(120).toString());
        assertThat(mine(mother, parts.get(2)).path("proofs").get(0).path("familyMessage").asString()).isEqualTo("No se lee la fecha");
        assertThat(mine(mother, parts.get(2)).has("receipt")).isFalse();
        problem(verify(t, parts.get(0), proof), 409, "payment-not-open");
        events();
        assertThat(treasuryEvents(g, "payment-rejected")).hasSize(1);
        // Now only the next one.
        ok(verify(t, parts.get(0), proof(mother, parts.get(0))));
        assertThat(owed(member)).containsExactly("1 6500 0 paid", "2 6500 0 pending", "3 6500 0 pending");
    }

    @Test
    void what_is_left_has_to_be_exactly_what_the_proof_says() throws Exception {
        Group g = paying(1);
        Family f = g.families().get(0);
        fee(g);
        String mother = mother(g, 0);
        List<UUID> p = partsOf(f.stays());
        UUID brothers = partsOf(f.moves()).get(0);
        UUID proof = Ids.newId();
        problem(startAll(mother, p.get(0), proof, List.of(p.get(1))), 409, "payments-left-changed");
        problem(startAll(mother, p.get(0), proof, List.of(p.get(1), brothers)), 409, "payments-left-changed");
        problem(startAll(mother, p.get(1), proof, List.of(p.get(0), p.get(2))), 409, "payments-left-changed");
        problem(startAll(mother, p.get(0), proof, IntStream.range(0, 12).mapToObj(i -> Ids.newId()).toList()), 400, "invalid-request");
        ok(startAll(mother, p.get(0), proof, List.of(p.get(1), p.get(2))));
        ok(startAll(mother, p.get(0), proof, List.of(p.get(2), p.get(1))));
        problem(startProof(mother, p.get(0), proof, "application/pdf", 10), 409, "file-not-available");

        // Choosing does not commit: with one started, the next part alone can still be paid.
        UUID all = started(mother, p.get(0), List.of(p.get(1), p.get(2)));
        ok(submit("POST", GROUP + "/" + p.get(2) + "/cancel", treasurer(g), null));
        problem(send(mother, p.get(0), all), 409, "payments-left-changed");
        assertThat(owed(f.stays())).containsExactly("1 6500 0 pending", "2 6500 0 pending", "3 6500 0 cancelled");
        proof(mother, p.get(0));
        problem(send(mother, p.get(0), all), 409, "payment-not-open");
        assertThat(owed(f.stays())).containsExactly("1 6500 0 in-review", "2 6500 0 pending", "3 6500 0 cancelled");
    }

    @Test
    void two_guardians_at_once_one_a_part_and_the_other_all_only_the_first_counts() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        fee(g);
        String mother = mother(g, 0);
        List<UUID> p = partsOf(member);
        List<Callable<Integer>> work = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            UUID all = started(mother, p.get(0), List.of(p.get(1), p.get(2)));
            work.add(() -> send(mother, p.get(0), all).statusCode());
            for (UUID part : p) {
                UUID one = Ids.newId();
                upload(ok(startProof(mother, part, one, "application/pdf", transfer().length)), transfer());
                work.add(() -> send(mother, part, one).statusCode());
            }
        }
        try (ExecutorService pool = Executors.newFixedThreadPool(work.size())) {
            for (var r : pool.invokeAll(work)) {
                assertThat(r.get()).isIn(200, 409);
            }
        }
        // Each part waits with one proof, and only one.
        assertThat(all("select count(*)::text from treasury.proof_pays x join treasury.proof s on s.id = x.proof_id where s.status = 'sent'"
                + " and x.payment_id in (select id from treasury.payment where member_id = '" + member + "') group by x.payment_id"))
                .containsExactly("1", "1", "1");
        assertThat(owed(member)).allSatisfy(o -> assertThat(o).endsWith("in-review"));
    }

    @Test
    void only_whoever_can_pay_and_never_from_another_group() throws Exception {
        Group a = paying(2);
        Group b = paying(1);
        fee(a);
        UUID member = a.families().get(0).stays();
        List<UUID> p = partsOf(member);
        List<UUID> others = p.subList(1, 3);
        for (String who : List.of(mother(a, 1), mother(b, 0))) {
            problem(startAll(who, p.get(0), Ids.newId(), others), 404, "not-found");
        }
        assertThat(startAll(null, p.get(0), Ids.newId(), others).statusCode()).isEqualTo(401);
        String mother = mother(a, 0);
        UUID proof = payAll(mother, p.get(0));
        problem(send(mother(b, 0), p.get(0), proof), 404, "not-found");
        problem(app("GET", MINE + "/" + p.get(1) + "/proofs/" + proof + "/link", mother(a, 1), null), 404, "not-found");
        ok(app("GET", MINE + "/" + p.get(1) + "/proofs/" + proof + "/link", mother, null));
        for (UUID part : p) {
            problem(verify(treasurer(b), part, proof), 404, "not-found");
            problem(reject(treasurer(b), part, proof), 404, "not-found");
        }
        assertThat(verify(session(a.secretary(), a.id()), p.get(0), proof).statusCode()).isEqualTo(403);
        withoutRight(a, 0, member, "pay");
        problem(startAll(mother, p.get(0), Ids.newId(), others), 403, "missing-right");
        problem(send(mother, p.get(0), proof), 403, "missing-right");
    }

    // --- An activity -------------------------------------------------------------------------------------------

    private static String part(LocalDate day, int cents) {
        return "{\"dueDate\":\"" + day + "\",\"amountCents\":" + cents + "}";
    }

    private static String inParts(String... parts) {
        return ",\"instalments\":[" + String.join(",", parts) + "]";
    }

    /** 290 euros: 100 to book it and 190 later. */
    private String camp() {
        return "\"priceCents\":29000" + inParts(part(in(12), 10000), part(in(18), 19000));
    }

    private void change(Group g, UUID activity, String conditions) throws Exception {
        String c = coordinator(g);
        ok(edit(c, activity, ok(get(KRAAL + "/" + activity, c)).path("version").asLong(), outing("Salida a la sierra", forSection(g.cubs()),
                dates(in(20), in(21)), "\"until\":\"" + in(10) + "\"," + conditions)));
        events();
    }

    private boolean complete(String token, UUID activity, UUID member) throws Exception {
        events();
        return mine(token, activity, member).path("complete").asBoolean();
    }

    @Test
    void a_camp_in_two_parts_is_complete_when_all_of_it_is_paid() throws Exception {
        Group g = paying(1);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        String t = treasurer(g);
        JsonNode a = outing(g, camp());
        assertThat(a.path("signUp").path("instalments")).hasSize(2);
        assertThat(family(mother, id(a)).path("signUp").path("instalments").get(1).path("amountCents").asInt()).isEqualTo(19000);
        ok(signUp(mother, id(a), f.stays()));
        ok(signUp(mother, id(a), f.moves()));
        events();
        assertThat(all("select source_position || '/' || source_parts || ' ' || amount_cents || ' ' || due_date from treasury.payment where member_id = '"
                + f.stays() + "' order by 1")).containsExactly("1/2 10000 " + in(12), "2/2 19000 " + in(18));
        assertThat(treasuryEvents(g, "payments-requested")).as("told once for each one").hasSize(2);

        List<UUID> p = partsOf(f.stays());
        ok(verify(t, p.get(0), proof(mother, p.get(0))));
        assertThat(complete(mother, id(a), f.stays())).isFalse();
        ok(verify(t, p.get(1), proof(mother, p.get(1))));
        assertThat(complete(mother, id(a), f.stays())).isTrue();

        UUID all = payAll(mother, partsOf(f.moves()).get(1));
        ok(verify(t, partsOf(f.moves()).get(0), all));
        assertThat(complete(mother, id(a), f.moves())).isTrue();
        assertThat(receipts(g)).hasSize(3);
        // Leaving gives both back.
        ok(leave(mother, id(mine(mother, id(a), f.stays()))));
        events();
        assertThat(ok(get(GROUP + "?status=refund-due", t)).path("payments")).extracting(PaymentFlowTest::id).containsExactlyInAnyOrderElementsOf(p);
    }

    @Test
    void whoever_signs_up_late_owes_the_same_with_what_passed_added_to_the_next_part() throws Exception {
        Group g = paying(1);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        JsonNode a = outing(g, "\"priceCents\":29000" + inParts(part(in(3), 10000), part(in(12), 9000), part(in(18), 10000)));
        days(id(a), in(-1), in(12), in(18));
        assertThat(family(mother, id(a)).path("signUp").path("instalments").valueStream().map(i -> i.path("amountCents").asInt())).containsExactly(19000, 10000);
        ok(signUp(mother, id(a), f.stays()));
        events();
        assertThat(owed(f.stays())).containsExactly("0 19000 0 pending", "0 10000 0 pending");
        assertThat(mine(mother, partsOf(f.stays()).get(0)).path("payment").path("instalment").path("of").asInt()).isEqualTo(2);
        days(id(a), in(-3), in(-2), in(-1));
        assertThat(family(mother, id(a)).path("signUp").has("instalments")).isFalse();
        ok(signUp(mother, id(a), f.moves()));
        events();
        assertThat(owed(f.moves())).containsExactly("0 29000 0 pending");
    }

    private static void days(UUID activity, LocalDate... days) throws Exception {
        assertThat(all("update activities.activity set instalment_dates = array[" + Stream.of(days).map(d -> "'" + d + "'").collect(Collectors.joining(","))
                + "]::date[] where id = '" + activity + "' returning 1")).hasSize(1);
    }

    @Test
    void changing_the_parts_only_changes_what_nobody_sent_and_they_still_add_up() throws Exception {
        Group g = paying(1);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        String t = treasurer(g);
        JsonNode a = outing(g, camp());
        ok(signUp(mother, id(a), f.stays()));
        ok(signUp(mother, id(a), f.moves()));
        events();
        UUID first = partsOf(f.stays()).get(0);
        ok(verify(t, first, proof(mother, first)));

        change(g, id(a), "\"priceCents\":30000" + inParts(part(in(12), 11000), part(in(15), 9000), part(in(18), 10000)));
        assertThat(owed(f.moves())).containsExactly("0 11000 0 pending", "0 9000 0 pending", "0 10000 0 pending");
        assertThat(owed(f.stays())).containsExactly("0 10000 0 paid", "0 9000 0 pending", "0 11000 0 pending");
        assertThat(mine(mother, first).path("payment").path("instalment").toString()).contains("\"of\":3");
        // Back to one: what is left of whoever paid a part, and all of it for the other.
        change(g, id(a), "\"priceCents\":30000");
        assertThat(owed(f.moves()).stream().filter(o -> o.endsWith("pending"))).containsExactly("0 30000 0 pending");
        assertThat(complete(mother, id(a), f.stays())).isFalse();
        assertThat(owed(f.stays()).stream().filter(o -> !o.endsWith("cancelled")).mapToInt(o -> Integer.parseInt(o.split(" ")[1])).sum()).isEqualTo(30000);
    }

    @Test
    void what_the_treasury_forgives_of_one_part_is_not_asked_for_in_another() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        String mother = mother(g, 0);
        String t = treasurer(g);
        JsonNode a = outing(g, camp());
        ok(signUp(mother, id(a), member));
        events();
        List<UUID> p = partsOf(member);
        ok(submit("POST", GROUP + "/" + p.get(1) + "/cancel", t, null));
        assertThat(complete(mother, id(a), member)).isFalse();
        change(g, id(a), "\"priceCents\":29000" + inParts(part(in(13), 10000), part(in(18), 19000)));
        assertThat(owed(member)).containsExactly("0 10000 0 pending", "0 19000 0 cancelled");
        ok(verify(t, p.get(0), proof(mother, p.get(0))));
        assertThat(complete(mother, id(a), member)).isTrue();
        change(g, id(a), "\"priceCents\":40000" + inParts(part(in(13), 10000), part(in(18), 30000)));
        assertThat(owed(member)).as("it was settled").containsExactly("0 10000 0 paid", "0 19000 0 cancelled");
    }

    @Test
    void the_parts_follow_each_other_and_add_up_to_the_price() throws Exception {
        Group g = paying(1);
        String c = coordinator(g);
        for (String wrong : List.of("\"priceCents\":29000" + inParts(part(in(12), 29000)), "\"priceCents\":29000" + inParts(part(in(12), 10000), part(in(18), 18999)),
                "\"priceCents\":29000" + inParts(part(in(18), 10000), part(in(12), 19000)), "\"priceCents\":29000" + inParts(part(in(12), 10000), part(in(12), 19000)),
                "\"priceCents\":29000" + inParts(part(in(12), 29000), part(in(18), 0)), "\"priceCents\":29000" + inParts(part(in(-1), 10000), part(in(18), 19000)),
                "\"priceCents\":29000" + inParts(part(in(12), 10000), part(in(800), 19000)), "\"priceCents\":29000,\"instalments\":[null,null]")) {
            HttpResponse<String> r = prepare(c, outing("Campamento", forSection(g.cubs()), dates(in(20), in(21)), wrong));
            problem(r, 400, "invalid-request");
            assertThat(r.body()).as(wrong).contains("\"instalments\"");
        }
    }
}
