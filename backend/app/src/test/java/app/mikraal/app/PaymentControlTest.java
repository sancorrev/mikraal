package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SyntheticGroups.Family;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.id.Ids;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Package 17, first part: who has paid, and marking it without a proof and undoing it. Made-up data. */
class PaymentControlTest extends PaymentFlowTest {

    private static final String BOARD = "/v1/kraal/payment-board";

    /** 195 euros in three parts, for the cubs. */
    private UUID fee(Group g) throws Exception {
        UUID id = Ids.newId();
        ok(submit("POST", "/v1/kraal/fees", treasurer(g), "{\"id\":\"" + id + "\",\"title\":\"Cuota de ronda\",\"amountCents\":19500,"
                + "\"allSections\":false,\"sectionIds\":[\"" + g.cubs() + "\"],\"dueDates\":[\"" + in(5) + "\",\"" + in(60) + "\",\"" + in(120)
                + "\"],\"siblingDiscount\":false}"));
        return id;
    }

    private static List<UUID> partsOf(UUID member) throws Exception {
        return all("select id::text from treasury.payment where member_id = '" + member + "' and status <> 'cancelled' order by due_date, id").stream()
                .map(UUID::fromString).toList();
    }

    private HttpResponse<String> mark(String token, UUID id, String method, LocalDate day, String note, UUID... payments) throws Exception {
        return submit("POST", GROUP + "/by-hand", token, "{\"id\":\"" + id + "\",\"paymentIds\":["
                + Arrays.stream(payments).map(p -> "\"" + p + "\"").collect(Collectors.joining(",")) + "],\"method\":\"" + method + "\",\"receivedOn\":\""
                + day + "\"" + (note == null ? "" : ",\"note\":\"" + note + "\"") + "}");
    }

    private JsonNode cash(Group g, UUID... payments) throws Exception {
        return ok(mark(treasurer(g), Ids.newId(), "cash", in(0), null, payments));
    }

    private HttpResponse<String> undo(String token, UUID payment, String reason) throws Exception {
        return submit("POST", GROUP + "/" + payment + "/undo", token, "{\"reason\":\"" + reason + "\"}");
    }

    private JsonNode board(Group g, String query) throws Exception {
        return ok(get(BOARD + query, treasurer(g)));
    }

    private static JsonNode row(JsonNode board, UUID member) {
        return board.path("rows").valueStream().filter(r -> r.path("member").path("id").asString().equals(member.toString())).findFirst().orElseThrow();
    }

    private static List<String> states(JsonNode row) {
        return row.path("payments").valueStream().map(p -> p.path("position").asInt() + " " + p.path("status").asString()).toList();
    }

    private String receipt(String token, UUID payment) throws Exception {
        HttpResponse<byte[]> r = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + MINE + "/" + payment + "/receipt"))
                .header("Authorization", "Bearer " + token).header("Mikraal-App", "1.0.0").build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(r.statusCode()).isEqualTo(200);
        return new PDFTextStripper().getText(Loader.loadPDF(r.body()));
    }

    // --- Who has paid --------------------------------------------------------------------------------------------

    @Test
    void the_board_has_everyone_who_was_asked_and_what_each_one_has_paid() throws Exception {
        Group g = paying(2);
        UUID fee = fee(g);
        UUID one = g.families().get(0).stays();
        UUID other = g.families().get(1).stays();
        UUID waits = partsOf(other).get(0);
        proof(mother(g, 1), waits);
        cash(g, partsOf(one).get(0));

        JsonNode b = board(g, "?sourceId=" + fee);
        assertThat(b.path("source").path("title").asString()).isEqualTo("Cuota de ronda");
        assertThat(b.path("source").path("kind").asString()).isEqualTo("fee");
        assertThat(b.path("sources")).hasSize(1);
        assertThat(b.path("parts")).hasSize(3);
        assertThat(b.path("parts").get(1).path("dueDate").asString()).isEqualTo(in(60).toString());
        int people = b.path("people").asInt();
        assertThat(b.path("rows")).hasSize(people);
        assertThat(b.path("askedCents").asInt()).isEqualTo(19500 * people);
        assertThat(b.path("paidCents").asInt()).isEqualTo(6500);
        JsonNode r = row(b, one);
        assertThat(states(r)).containsExactly("1 paid", "2 pending", "3 pending");
        assertThat(r.path("payments").get(0).path("byHand").asString()).isEqualTo("cash");
        assertThat(r.path("paidCents").asInt()).isEqualTo(6500);
        assertThat(r.path("leftCents").asInt()).isEqualTo(13000);
        assertThat(r.path("inGroup").asBoolean()).isTrue();
        assertThat(states(row(b, other))).containsExactly("1 in-review", "2 pending", "3 pending");

        // The totals do not change with the filters.
        cash(g, partsOf(one).get(1), partsOf(one).get(2));
        JsonNode paid = board(g, "?sourceId=" + fee + "&state=paid");
        assertThat(paid.path("rows")).hasSize(1);
        assertThat(paid.path("people").asInt()).isEqualTo(people);
        assertThat(board(g, "?sourceId=" + fee + "&state=left").path("rows")).hasSize(people - 1);
        assertThat(board(g, "?sourceId=" + fee + "&state=overdue").path("rows")).isEmpty();
        assertThat(board(g, "?sourceId=" + fee + "&sectionId=" + g.cubs()).path("rows")).hasSize(people);
        assertThat(board(g, "?sourceId=" + fee + "&sectionId=" + Ids.newId()).path("rows")).isEmpty();
        problem(get(BOARD + "?state=late", treasurer(g)), 400, "invalid-request");
        problem(get(BOARD + "?sourceId=" + Ids.newId(), treasurer(g)), 404, "not-found");
    }

    @Test
    void without_choosing_it_has_everything_and_a_search_finds_people() throws Exception {
        Group g = paying(1);
        fee(g);
        UUID member = g.families().get(0).stays();
        asked(g, member, "Saco de dormir", 4000, in(3));
        JsonNode b = board(g, "");
        assertThat(b.has("source")).isFalse();
        assertThat(b.path("parts")).isEmpty();
        assertThat(b.path("sources")).as("what is asked of one family is not something to choose").hasSize(1);
        JsonNode r = row(b, member);
        assertThat(r.path("askedCents").asInt()).isEqualTo(23500);
        assertThat(r.path("payments")).hasSize(4);
        String name = r.path("member").path("surnames").asString().split(" ")[0];
        assertThat(board(g, "?search=" + java.net.URLEncoder.encode(name, StandardCharsets.UTF_8)).path("rows")).isNotEmpty();
        assertThat(board(g, "?search=nadieasi").path("rows")).isEmpty();
        // What nobody asks for any more is not there.
        ok(submit("POST", GROUP + "/" + partsOf(member).get(3) + "/cancel", treasurer(g), null));
        assertThat(row(board(g, ""), member).path("askedCents").asInt()).isEqualTo(17000);
    }

    @Test
    void whoever_leaves_stays_with_what_they_paid() throws Exception {
        Group g = paying(1);
        UUID fee = fee(g);
        UUID member = g.families().get(0).stays();
        cash(g, partsOf(member).get(0));
        goTo(in(1), MADRID);
        ok(submit("POST", "/v1/kraal/members/" + member + "/withdrawal", session(g.secretary(), g.id()),
                "{\"id\":\"" + Ids.newId() + "\",\"lastDay\":\"" + in(-1) + "\"}"));
        events();
        JsonNode r = row(board(g, "?sourceId=" + fee), member);
        assertThat(r.path("inGroup").asBoolean()).isFalse();
        assertThat(states(r)).contains("1 paid");
        assertThat(r.path("paidCents").asInt()).isEqualTo(6500);
    }

    @Test
    void the_file_has_the_same_and_it_is_audited_who_took_it() throws Exception {
        Group g = paying(1);
        UUID fee = fee(g);
        UUID member = g.families().get(0).stays();
        cash(g, partsOf(member).get(0));
        HttpResponse<String> f = get(BOARD + "/file?sourceId=" + fee, treasurer(g));
        assertThat(f.statusCode()).isEqualTo(200);
        assertThat(f.headers().firstValue("Content-Type").orElseThrow()).startsWith("text/csv");
        assertThat(f.headers().firstValue("Cache-Control").orElseThrow()).contains("no-store");
        assertThat(f.headers().firstValue("Content-Disposition").orElseThrow()).contains("attachment").contains(".csv");
        String[] lines = f.body().split("\r\n");
        assertThat(lines[0]).isEqualTo("\uFEFF\"Apellidos\";\"Nombre\";\"Sección\";\"Plazo 1\";\"Plazo 2\";\"Plazo 3\";\"Pedido\";\"Pagado\";\"Le queda\"");
        assertThat(Stream.of(lines).filter(l -> l.contains("\"Pagado\";\"Pendiente\";\"Pendiente\";\"195,00\";\"65,00\";\"130,00\""))).hasSize(1);
        assertThat(all("select action from platform.audit where tenant_id = '" + g.id() + "' and data = 'treasury.payment-board'")).containsExactly("export");
        // A name that would be a formula is only text.
        all("update groups.person set surnames = '=1+1' where id = '" + member + "'");
        assertThat(get(BOARD + "/file?sourceId=" + fee, treasurer(g)).body()).contains("\"'=1+1\"");
    }

    // --- By hand ---------------------------------------------------------------------------------------------------

    @Test
    void marking_all_the_parts_leaves_one_receipt_that_says_how_and_tells_the_family_once() throws Exception {
        Group g = paying(1);
        Family f = g.families().get(0);
        fee(g);
        List<UUID> parts = partsOf(f.stays());
        String t = treasurer(g);
        UUID batch = Ids.newId();
        UUID[] all = parts.toArray(UUID[]::new);
        JsonNode r = ok(mark(t, batch, "cash", in(-3), "Lo trajo la abuela", all));
        assertThat(ok(mark(t, batch, "cash", in(-3), "Lo trajo la abuela", all))).as("sent twice").isEqualTo(r);
        problem(mark(t, batch, "transfer", in(-3), "Lo trajo la abuela", all), 409, "conflict");
        assertThat(r.path("payments")).hasSize(3).allSatisfy(p -> {
            assertThat(p.path("status").asString()).isEqualTo("paid");
            assertThat(p.path("byHand").path("method").asString()).isEqualTo("cash");
            assertThat(p.path("together").path("amountCents").asInt()).isEqualTo(19500);
        });
        assertThat(owed(f.stays())).containsExactly("1 6500 0 paid", "2 6500 0 paid", "3 6500 0 paid");

        String mother = mother(g, 0);
        JsonNode mine = mine(mother, parts.get(1));
        String number = mine.path("receipt").path("number").asString();
        assertThat(receipt(mother, parts.get(1))).contains(number, "195,00", "En mano", "Recibido por el grupo el", "plazos 1, 2, 3/3");
        assertThat(mine.toString()).as("the note is only for the treasury").doesNotContain("abuela");
        JsonNode d = forTreasury(g, parts.get(2));
        assertThat(d.path("handRecords")).hasSize(1);
        assertThat(d.path("handRecords").get(0).path("note").asString()).isEqualTo("Lo trajo la abuela");
        assertThat(d.path("handRecords").get(0).path("receiptNumber").asString()).isEqualTo(number);
        assertThat(d.path("handRecords").get(0).path("name").asString()).isNotEmpty();
        assertThat(d.path("handRecords").get(0).has("undoneAt")).isFalse();
        events();
        assertThat(treasuryEvents(g, "payment-verified")).hasSize(1).allSatisfy(e -> assertThat(e).doesNotContain("abuela").doesNotContain("cash"));
    }

    @Test
    void several_families_at_once_get_a_receipt_each() throws Exception {
        Group g = paying(2);
        fee(g);
        UUID one = g.families().get(0).stays();
        UUID other = g.families().get(1).stays();
        UUID apart = asked(g, one, "Saco de dormir", 4000, in(3));
        cash(g, apart, partsOf(other).get(0), partsOf(one).get(1), partsOf(one).get(2));
        assertThat(all("select id::text from treasury.receipt where tenant_id = '" + g.id() + "'")).hasSize(3);
    }

    @Test
    void all_or_none_and_a_proof_gets_its_answer_first() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        fee(g);
        List<UUID> parts = partsOf(member);
        proof(mother(g, 0), parts.get(0));
        HttpResponse<String> r = mark(treasurer(g), Ids.newId(), "cash", in(0), null, parts.get(0), parts.get(1));
        problem(r, 409, "payments-not-open");
        assertThat(r.body()).contains(parts.get(0).toString()).doesNotContain(parts.get(1).toString());
        assertThat(owed(member)).containsExactly("1 6500 0 in-review", "2 6500 0 pending", "3 6500 0 pending");
        assertThat(all("select id::text from treasury.payment_by_hand where tenant_id = '" + g.id() + "'")).isEmpty();
    }

    @Test
    void what_makes_no_sense_is_not_marked() throws Exception {
        Group g = paying(1);
        UUID p = asked(g, g.families().get(0).stays(), "Saco de dormir", 4000, in(3));
        String t = treasurer(g);
        problem(mark(t, Ids.newId(), "cash", in(1), null, p), 400, "invalid-request");
        problem(mark(t, Ids.newId(), "cash", in(0).minusYears(1).minusDays(1), null, p), 400, "invalid-request");
        problem(mark(t, Ids.newId(), "bizum", in(0), null, p), 400, "invalid-request");
        problem(mark(t, Ids.newId(), "cash", in(0), "x".repeat(201), p), 400, "invalid-request");
        problem(mark(t, Ids.newId(), "cash", in(0), null), 400, "invalid-request");
        problem(submit("POST", GROUP + "/by-hand", t, "{\"paymentIds\":[\"" + p + "\"],\"method\":\"cash\",\"receivedOn\":\"" + in(0) + "\"}"), 400,
                "invalid-request");
        problem(mark(t, Ids.newId(), "cash", in(0), null, p, Ids.newId()), 404, "not-found");
        assertThat(paymentStatus(forTreasury(g, p))).isEqualTo("pending");
    }

    @Test
    void two_people_marking_the_same_leave_one_receipt() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        fee(g);
        UUID[] parts = partsOf(member).toArray(UUID[]::new);
        String t = treasurer(g);
        try (ExecutorService pool = Executors.newFixedThreadPool(4)) {
            List<Callable<HttpResponse<String>>> all = new ArrayList<>();
            for (int i = 0; i < 4; i++) {
                all.add(() -> mark(t, Ids.newId(), "cash", in(0), null, parts));
            }
            List<Integer> codes = new ArrayList<>();
            for (var f : pool.invokeAll(all)) {
                codes.add(f.get().statusCode());
            }
            assertThat(codes).containsExactlyInAnyOrder(200, 409, 409, 409);
        }
        assertThat(all("select id::text from treasury.receipt where tenant_id = '" + g.id() + "'")).hasSize(1);
    }

    // --- Undo --------------------------------------------------------------------------------------------------------

    @Test
    void undoing_leaves_all_as_it_was_with_the_receipt_void_and_it_can_be_paid_again() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        fee(g);
        List<UUID> parts = partsOf(member);
        String mother = mother(g, 0);
        String t = treasurer(g);
        // One of them had been rejected, and goes back to that.
        ok(reject(t, parts.get(0), proof(mother, parts.get(0))));
        cash(g, parts.get(0), parts.get(1));
        String number = mine(mother, parts.get(0)).path("receipt").path("number").asString();

        problem(undo(t, parts.get(1), " "), 400, "invalid-request");
        JsonNode d = ok(undo(t, parts.get(1), "Era de otra familia"));
        assertThat(ok(undo(t, parts.get(1), "Otra vez"))).isEqualTo(d);
        assertThat(owed(member)).containsExactly("1 6500 0 rejected", "2 6500 0 pending", "3 6500 0 pending");
        assertThat(d.has("receipt")).isFalse();
        assertThat(d.path("handRecords").get(0).path("receiptNumber").asString()).isEqualTo(number);
        assertThat(d.path("handRecords").get(0).path("undoneReason").asString()).isEqualTo("Era de otra familia");
        JsonNode mine = mine(mother, parts.get(1));
        assertThat(mine.has("receipt")).isFalse();
        assertThat(mine.toString()).doesNotContain("otra familia");
        assertThat(app("GET", MINE + "/" + parts.get(1) + "/receipt", mother, null).statusCode()).isEqualTo(404);
        events();
        assertThat(treasuryEvents(g, "payment-reopened")).hasSize(1).allSatisfy(e -> assertThat(e).doesNotContain("otra familia"));
        assertThat(all("select kind from activities.notification where tenant_id = '" + g.id() + "'")).contains("payment-verified", "payment-reopened");

        // Again by hand, and then the other with a proof: the number of the void one is not used again.
        cash(g, parts.get(0));
        ok(verify(t, parts.get(1), proof(mother, parts.get(1))));
        assertThat(mine(mother, parts.get(0)).path("receipt").path("number").asString()).isNotEqualTo(number);
        assertThat(mine(mother, parts.get(1)).path("receipt").path("number").asString()).isNotEqualTo(number);
        assertThat(all("select distinct number::text from treasury.receipt where tenant_id = '" + g.id() + "'")).hasSize(3);
        problem(undo(t, parts.get(1), "No"), 409, "payment-not-by-hand");
        problem(undo(t, parts.get(2), "No"), 409, "payment-not-by-hand");
    }

    @Test
    void of_an_activity_it_completes_the_signup_until_it_is_undone_and_a_refund_keeps_it() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).stays();
        String mother = mother(g, 0);
        JsonNode a = outing(g, "\"priceCents\":3000");
        UUID signup = id(only(ok(signUp(mother, id(a), member))));
        events();
        UUID payment = partsOf(member).get(0);
        assertThat(board(g, "").path("sources").get(0).path("kind").asString()).isEqualTo("activity");
        assertThat(states(row(board(g, "?sourceId=" + id(a)), member))).containsExactly("1 pending");
        cash(g, payment);
        events();
        assertThat(mine(mother, id(a), member).path("complete").asBoolean()).isTrue();
        ok(undo(treasurer(g), payment, "Me he equivocado"));
        events();
        assertThat(mine(mother, id(a), member).path("complete").asBoolean()).isFalse();
        cash(g, payment);
        events();
        assertThat(mine(mother, id(a), member).path("complete").asBoolean()).isTrue();
        ok(leave(mother, signup));
        events();
        problem(undo(treasurer(g), payment, "Ya no"), 409, "payment-has-refund");
    }

    // --- Who ---------------------------------------------------------------------------------------------------------

    @Test
    void only_whoever_handles_the_money_and_never_of_another_group() throws Exception {
        Group a = paying(1);
        Group b = paying(1);
        UUID fee = fee(a);
        UUID p = partsOf(a.families().get(0).stays()).get(0);
        for (String who : List.of(session(a.secretary(), a.id()), session(a.cubsCoordinator(), a.id()))) {
            assertThat(get(BOARD, who).statusCode()).isEqualTo(403);
            assertThat(get(BOARD + "/file", who).statusCode()).isEqualTo(403);
            assertThat(mark(who, Ids.newId(), "cash", in(0), null, p).statusCode()).isEqualTo(403);
            assertThat(undo(who, p, "No").statusCode()).isEqualTo(403);
        }
        assertThat(get(BOARD, null).statusCode()).isEqualTo(401);
        assertThat(get(BOARD + "/file", null).statusCode()).isEqualTo(401);
        assertThat(mark(null, Ids.newId(), "cash", in(0), null, p).statusCode()).isEqualTo(401);
        assertThat(undo(null, p, "No").statusCode()).isEqualTo(401);
        String other = treasurer(b);
        assertThat(ok(get(BOARD, other)).path("rows")).isEmpty();
        assertThat(ok(get(BOARD, other)).path("sources")).isEmpty();
        problem(get(BOARD + "?sourceId=" + fee, other), 404, "not-found");
        problem(get(BOARD + "/file?sourceId=" + fee, other), 404, "not-found");
        problem(mark(other, Ids.newId(), "cash", in(0), null, p), 404, "not-found");
        cash(a, p);
        problem(undo(other, p, "No"), 404, "not-found");
        assertThat(paymentStatus(forTreasury(a, p))).isEqualTo("paid");
        ok(get(BOARD, session(a.coordinator(), a.id())));
    }
}
