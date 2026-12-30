package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SyntheticGroups.Family;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.platform.id.Ids;
import app.mikraal.treasury.api.OverduePayments;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/** Package 13, first part: the group's account, a payment, its proof and its receipt. Made-up data. */
class PaymentsTest extends PaymentFlowTest {

    @Autowired
    OverduePayments overdue;

    // --- The way there -----------------------------------------------------------------------------------------

    @Test
    void a_family_transfers_sends_the_proof_and_gets_its_receipt() throws Exception {
        Group g = paying(1);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        UUID id = asked(g, f.stays(), "Saco de dormir", 2550, in(5));

        JsonNode o = overview(mother);
        assertThat(o.path("toPayCents").asInt()).isEqualTo(2550);
        assertThat(o.path("toPay").get(0).path("member").path("name").asString()).startsWith("Peque");
        assertThat(o.path("toPay").get(0).path("overdue").asBoolean()).isFalse();

        JsonNode d = mine(mother, id);
        String reference = d.path("reference").asString();
        assertThat(reference).matches("SAC\\d{2}-[A-HJ-NP-Z2-9]{3}-[A-HJ-NP-Z2-9]{3}").doesNotContain(" ");
        assertThat(d.path("account").path("iban").asString()).isEqualTo(IBAN);
        assertThat(d.path("account").path("changed").asBoolean()).isFalse();
        assertThat(d.path("canSend").asBoolean()).isTrue();
        assertThat(d.has("receipt")).isFalse();

        UUID proof = proof(mother, id);
        assertThat(paymentStatus(mine(mother, id))).isEqualTo("in-review");
        ok(send(mother, id, proof));
        assertThat(overview(mother).path("toPayCents").asInt()).isZero();
        assertThat(overview(mother).path("inReview")).hasSize(1);
        problem(app("GET", MINE + "/" + id + "/receipt", mother, null), 404, "not-found");

        String treasurer = treasurer(g);
        JsonNode page = ok(get(GROUP + "?status=in-review", treasurer));
        assertThat(page.path("payments")).hasSize(1);
        assertThat(page.path("payments").get(0).path("reference").asString()).isEqualTo(reference);
        JsonNode k = forTreasury(g, id);
        assertThat(k.path("proofs").get(0).path("name").asString()).startsWith("Madre");
        JsonNode paid = ok(verify(treasurer, id, proof));
        assertThat(paymentStatus(paid)).isEqualTo("paid");
        assertThat(paid.path("verifiedCents").asInt()).isEqualTo(2550);
        assertThat(paid.path("steps")).extracting(s -> s.path("to").asString()).containsExactly("pending", "in-review", "paid");
        String number = paid.path("receipt").path("number").asString();
        assertThat(number).isEqualTo(today(MADRID).getYear() + "-0001");
        // Pressing twice changes nothing.
        assertThat(ok(verify(treasurer, id, proof))).isEqualTo(paid);

        JsonNode after = overview(mother);
        assertThat(after.path("toPay")).isEmpty();
        assertThat(after.path("history").get(0).path("payments").get(0).path("id").asString()).isEqualTo(id.toString());
        assertThat(mine(mother, id).path("reference").asString()).isEqualTo(reference);
        HttpResponse<byte[]> pdf = bytes(MINE + "/" + id + "/receipt", mother);
        assertThat(pdf.statusCode()).isEqualTo(200);
        assertThat(pdf.headers().firstValue("cache-control").orElse("")).contains("no-store");
        String text = new PDFTextStripper().getText(Loader.loadPDF(pdf.body()));
        assertThat(text).contains(number, "Saco de dormir", "25,50", reference, "Peque").doesNotContainIgnoringCase("factura").doesNotContain(IBAN);
        assertThat(bytes(GROUP + "/" + id + "/receipt", treasurer).statusCode()).isEqualTo(200);

        // What it says is not in the clear in the database.
        assertThat(all("select position('Saco'::bytea in content)::text from treasury.receipt where payment_id = '" + id + "'")).containsExactly("0");
        for (String type : List.of("payments-requested", "payment-verified", "receipt-issued", "payment-no-longer-due")) {
            assertThat(treasuryEvents(g, "treasury." + type + ".v1")).as(type).hasSize(1)
                    .allSatisfy(e -> assertThat(e).doesNotContain("Saco").doesNotContain("2550").doesNotContain("Peque"));
        }
    }

    @Test
    void a_proof_that_is_not_good_is_asked_for_again() throws Exception {
        Group g = paying(1);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        String treasurer = treasurer(g);
        UUID id = asked(g, f.moves(), "Fular", 900, in(5));
        String reference = mine(mother, id).path("reference").asString();
        UUID first = proof(mother, id);

        problem(submit("POST", GROUP + "/" + id + "/reject", treasurer, "{\"proofId\":\"" + first + "\",\"familyMessage\":\" \"}"), 400,
                "invalid-request");
        ok(reject(treasurer, id, first));
        ok(reject(treasurer, id, first));
        problem(verify(treasurer, id, first), 409, "payment-not-open");
        JsonNode d = mine(mother, id);
        assertThat(paymentStatus(d)).isEqualTo("rejected");
        assertThat(d.path("proofs").get(0).path("familyMessage").asString()).isEqualTo("No se lee la fecha");
        assertThat(d.path("reference").asString()).isEqualTo(reference);
        assertThat(overview(mother).path("toPayCents").asInt()).isEqualTo(900);

        UUID second = proof(mother, id);
        // Whoever still had the first one open does not accept the second without looking at it.
        problem(submit("POST", GROUP + "/" + id + "/reject", treasurer, "{\"proofId\":\"" + Ids.newId() + "\",\"familyMessage\":\"x\"}"), 404, "not-found");
        problem(verify(treasurer, id, first), 409, "payment-not-open");
        assertThat(paymentStatus(mine(mother, id))).isEqualTo("in-review");
        assertThat(paymentStatus(ok(verify(treasurer, id, second)))).isEqualTo("paid");
        assertThat(forTreasury(g, id).path("proofs")).hasSize(2);
        problem(startProof(mother, id, Ids.newId(), "application/pdf", 10), 409, "payment-not-open");
    }

    @Test
    void a_file_that_is_not_what_it_says_does_not_reach_the_treasury() throws Exception {
        Group g = paying(1);
        String mother = mother(g, 0);
        UUID id = asked(g, g.families().get(0).moves(), "Fular", 900, in(5));
        problem(startProof(mother, id, Ids.newId(), "text/html", 10), 415, "file-type-not-allowed");
        problem(startProof(mother, id, Ids.newId(), "application/pdf", 11 * 1024 * 1024), 413, "file-too-large");
        UUID proof = Ids.newId();
        JsonNode upload = ok(startProof(mother, id, proof, "application/pdf", 10));
        problem(send(mother, id, proof), 409, "file-not-uploaded");
        upload(upload, DocumentsTest.executable());
        problem(send(mother, id, proof), 415, "file-type-not-allowed");
        problem(send(mother, id, proof), 409, "file-not-available");
        assertThat(paymentStatus(mine(mother, id))).isEqualTo("pending");
        assertThat(mine(mother, id).path("proofs")).isEmpty();
    }

    // --- Who sees it -------------------------------------------------------------------------------------------

    @Test
    void only_whoever_can_pay_sees_it_and_only_their_own_proof() throws Exception {
        Group g = paying(2);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        UUID id = asked(g, f.moves(), "Fular", 900, in(5));
        UUID proof = proof(mother, id);

        String other = mother(g, 1);
        problem(app("GET", MINE + "/" + id, other, null), 404, "not-found");
        problem(app("GET", MINE + "?memberId=" + f.moves(), other, null), 404, "not-found");
        assertThat(overview(other).path("inReview")).isEmpty();
        problem(app("GET", MINE + "/" + id + "/proofs/" + proof + "/link", other, null), 404, "not-found");
        assertThat(app("GET", MINE, null, null).statusCode()).isEqualTo(401);
        assertThat(get(GROUP, null).statusCode()).isEqualTo(401);

        String url = ok(app("GET", MINE + "/" + id + "/proofs/" + proof + "/link", mother, null)).path("url").asString();
        assertThat(open(url)).isEqualTo(200);

        // The other guardian, with the right too, knows it was sent but does not open it.
        assertThat(all("update treasury.proof set account_id = '" + Ids.newId() + "' where id = '" + proof + "' returning 1")).hasSize(1);
        assertThat(mine(mother, id).path("proofs").get(0).path("sentByMe").asBoolean()).isFalse();
        problem(app("GET", MINE + "/" + id + "/proofs/" + proof + "/link", mother, null), 404, "not-found");
        assertThat(open(url)).isEqualTo(403);

        withoutRight(g, 0, f.moves(), "pay");
        problem(app("GET", MINE + "/" + id, mother, null), 403, "missing-right");
        problem(app("GET", MINE + "?memberId=" + f.moves(), mother, null), 403, "missing-right");
        JsonNode o = overview(mother);
        assertThat(o.path("inReview")).isEmpty();
        assertThat(ok(app("GET", "/v1/family/home", mother, null)).toString()).doesNotContain("Fular");
        assertThat(all("select iban from treasury.group_account where tenant_id = '" + g.id() + "'")).containsExactly(IBAN);
    }

    @Test
    void only_the_treasury_and_the_group_coordination_handle_the_money() throws Exception {
        Group g = paying(1);
        UUID id = asked(g, g.families().get(0).moves(), "Fular", 900, in(5));
        for (var who : List.of(g.treasurer(), g.coordinator())) {
            assertThat(ok(get(GROUP, session(who, g.id()))).path("payments")).hasSize(1);
        }
        String some = "\"" + Ids.newId() + "\"";
        for (String who : List.of(session(g.secretary(), g.id()), session(g.cubsCoordinator(), g.id()))) {
            for (String path : List.of(GROUP, GROUP + "/" + id, "/v1/kraal/payments-summary", "/v1/kraal/payment-members", "/v1/kraal/treasury-settings",
                    "/v1/kraal/fees", "/v1/kraal/payment-plans", "/v1/kraal/payment-plans/" + id, GROUP + "/" + id + "/receipt",
                    GROUP + "/" + id + "/proofs/" + id + "/link")) {
                assertThat(get(path, who).statusCode()).as(path).isEqualTo(403);
            }
            assertThat(ask(who, Ids.newId(), g.families().get(0).moves(), "x", 100, in(3)).statusCode()).isEqualTo(403);
            assertThat(changeAccount(who, Ids.newId(), OTHER_IBAN).statusCode()).isEqualTo(403);
            for (String[] w : new String[][] {{GROUP + "/" + id + "/verify", "{\"proofId\":" + some + "}"},
                    {GROUP + "/" + id + "/reject", "{\"proofId\":" + some + ",\"familyMessage\":\"x\"}"}, {GROUP + "/" + id + "/cancel", null},
                    {GROUP + "/" + id + "/refund", "{\"outcome\":\"refunded\"}"}, {"/v1/kraal/fees/" + id + "/close", "{\"cancelUnpaid\":true}"},
                    {"/v1/kraal/fees/preview", "{\"amountCents\":1,\"allSections\":true,\"dueDates\":[\"" + in(1) + "\"],\"siblingDiscount\":false}"},
                    {"/v1/kraal/payment-plans/" + id + "/confirm", "{\"version\":1}"}}) {
                assertThat(submit("POST", w[0], who, w[1]).statusCode()).as(w[0]).isEqualTo(403);
            }
            assertThat(submit("PUT", "/v1/kraal/treasury-settings/sibling-discount", who, "{\"twoPercent\":1,\"threeOrMorePercent\":2}").statusCode())
                    .isEqualTo(403);
        }
        assertThat(ok(get("/v1/kraal/workspace", treasurer(g))).path("destinations")).anySatisfy(d ->
                assertThat(d.toString()).contains("payments"));
        assertThat(ok(get("/v1/kraal/workspace", session(g.secretary(), g.id()))).path("destinations").toString()).doesNotContain("payments");
    }

    @Test
    void nothing_of_a_group_is_seen_from_another() throws Exception {
        Group a = paying(1);
        Group b = paying(1);
        UUID id = asked(a, a.families().get(0).moves(), "Fular", 900, in(5));
        UUID proof = proof(mother(a, 0), id);
        UUID account = UUID.fromString(ok(get("/v1/kraal/treasury-settings", treasurer(a))).path("account").path("id").asString());
        String t = treasurer(b);
        String family = mother(b, 0);
        assertThat(ok(get(GROUP, t)).path("payments")).isEmpty();
        assertThat(ok(get(GROUP + "?memberId=" + a.families().get(0).moves(), t)).path("payments")).isEmpty();
        assertThat(ok(get(GROUP + "?search=Fular", t)).path("payments")).isEmpty();
        assertThat(ok(get("/v1/kraal/payments-summary", t)).path("inReview").asInt()).isZero();
        assertThat(ok(get("/v1/kraal/payment-members", t)).toString()).doesNotContain(a.families().get(0).moves().toString());
        problem(get(GROUP + "/" + id, t), 404, "not-found");
        problem(get(GROUP + "/" + id + "/receipt", t), 404, "not-found");
        problem(get(GROUP + "/" + id + "/proofs/" + proof + "/link", t), 404, "not-found");
        problem(verify(t, id, proof), 404, "not-found");
        problem(reject(t, id, proof), 404, "not-found");
        problem(submit("POST", GROUP + "/" + id + "/cancel", t, null), 404, "not-found");
        problem(submit("POST", GROUP + "/" + id + "/refund", t, "{\"outcome\":\"refunded\"}"), 404, "not-found");
        problem(ask(t, id, b.families().get(0).moves(), "Fular", 900, in(5)), 409, "conflict");
        problem(ask(t, Ids.newId(), a.families().get(0).moves(), "Fular", 900, in(5)), 400, "invalid-request");
        problem(changeAccount(justSignedIn(b.treasurer(), b), account, IBAN), 409, "conflict");
        problem(app("GET", MINE + "/" + id, family, null), 404, "not-found");
        problem(startProof(family, id, Ids.newId(), "application/pdf", 10), 404, "not-found");
        problem(send(family, id, proof), 404, "not-found");
        problem(app("GET", MINE + "/" + id + "/receipt", family, null), 404, "not-found");
        problem(app("POST", "/v1/family/group-accounts/" + account + "/acknowledge", family, null), 404, "not-found");
        assertThat(paymentStatus(forTreasury(a, id))).isEqualTo("in-review");
    }

    // --- The account -------------------------------------------------------------------------------------------

    @Test
    void changing_the_account_asks_to_sign_in_again_tells_everyone_and_is_audited() throws Exception {
        Group g = paying(1);
        String mother = mother(g, 0);
        UUID id = asked(g, g.families().get(0).moves(), "Fular", 900, in(5));
        UUID change = Ids.newId();
        String token = justSignedIn(g.treasurer(), g);
        problem(changeAccount(token, change, "ES91 2100 0418 4502 0005 1333"), 400, "invalid-request");
        // Without knowing when they signed in, or eleven minutes later.
        problem(changeAccount(treasurer(g), change, OTHER_IBAN), 403, "sign-in-again-required");
        later(Duration.ofMinutes(11));
        assertThat(problem(changeAccount(token, change, OTHER_IBAN), 403, "sign-in-again-required").path("maxAgeSeconds").asInt()).isEqualTo(600);
        assertThat(mine(mother, id).path("account").path("iban").asString()).isEqualTo(IBAN);

        JsonNode s = ok(changeAccount(justSignedIn(g.treasurer(), g), change, "DE89 3704 0044 0532 0130 00"));
        assertThat(s.path("account").path("iban").asString()).isEqualTo(OTHER_IBAN);
        assertThat(ok(changeAccount(treasurer(g), change, OTHER_IBAN))).as("the same one again").isEqualTo(s);
        assertThat(all("select iban from treasury.group_account where tenant_id = '" + g.id() + "' order by valid_from")).containsExactly(IBAN, OTHER_IBAN);
        assertThat(all("select action from platform.audit where tenant_id = '" + g.id() + "' and data = 'treasury.group-account'")).hasSize(2);

        // At any hour: it could be a fraud.
        goTo(today(MADRID), MADRID, 23, 30);
        events();
        send();
        assertThat(outcomes(g.coordinator(), "group-account-changed")).containsExactly("sent");
        assertThat(kinds(g.secretary())).doesNotContain("group-account");

        JsonNode account = mine(mother, id).path("account");
        assertThat(account.path("changed").asBoolean()).isTrue();
        assertThat(mine(mother, id).path("account").path("changed").asBoolean()).as("looking at it is not saying so").isTrue();
        assertThat(app("POST", "/v1/family/group-accounts/" + change + "/acknowledge", mother, null).statusCode()).isEqualTo(204);
        assertThat(app("POST", "/v1/family/group-accounts/" + change + "/acknowledge", mother, null).statusCode()).isEqualTo(204);
        assertThat(mine(mother, id).path("account").path("changed").asBoolean()).isFalse();
    }

    @Test
    void without_an_account_nobody_is_asked_for_money() throws Exception {
        Group g = group(1);
        problem(ask(treasurer(g), Ids.newId(), g.families().get(0).moves(), "Fular", 900, in(5)), 409, "group-account-missing");
        assertThat(ok(get("/v1/kraal/treasury-settings", treasurer(g))).has("account")).isFalse();
    }

    // --- For the treasury --------------------------------------------------------------------------------------

    @Test
    void asking_one_family_for_a_payment() throws Exception {
        Group g = paying(1);
        UUID member = g.families().get(0).moves();
        String t = treasurer(g);
        UUID id = Ids.newId();
        JsonNode r = ok(ask(t, id, member, "Fular", 900, in(5)));
        assertThat(ok(ask(t, id, member, "Fular", 900, in(5)))).isEqualTo(r);
        problem(ask(t, id, member, "Fular", 901, in(5)), 409, "conflict");
        problem(ask(t, Ids.newId(), member, "Fular", 0, in(5)), 400, "invalid-request");
        problem(ask(t, Ids.newId(), member, " ", 900, in(5)), 400, "invalid-request");
        problem(ask(t, Ids.newId(), member, "Fular", 900, in(-1)), 400, "invalid-request");
        problem(ask(t, Ids.newId(), Ids.newId(), "Fular", 900, in(5)), 400, "invalid-request");
        assertThat(treasuryEvents(g, "payments-requested")).hasSize(1);

        assertThat(paymentStatus(ok(submit("POST", GROUP + "/" + id + "/cancel", t, null)))).isEqualTo("cancelled");
        ok(submit("POST", GROUP + "/" + id + "/cancel", t, null));
        problem(app("GET", MINE + "/" + id, mother(g, 0), null), 404, "not-found");
        assertThat(overview(mother(g, 0)).path("toPay")).isEmpty();

        UUID sent = asked(g, member, "Fular", 900, in(5));
        UUID proof = proof(mother(g, 0), sent);
        problem(submit("POST", GROUP + "/" + sent + "/cancel", t, null), 409, "payment-not-open");
        ok(get(GROUP + "/" + sent + "/proofs/" + proof + "/link", t));
        assertThat(all("select reason from platform.audit where tenant_id = '" + g.id() + "' and data = 'treasury.proof'")).containsExactly("file-link");
    }

    @Test
    void the_list_is_searched_and_goes_by_pages() throws Exception {
        Group g = paying(1);
        Family f = g.families().get(0);
        String t = treasurer(g);
        List<UUID> all = new ArrayList<>();
        for (int i = 0; i < 53; i++) {
            UUID id = Ids.newId();
            ok(ask(t, id, i % 2 == 0 ? f.moves() : f.stays(), "Pago " + i, 100 + i, in(i / 3)));
            all.add(id);
        }
        for (String filter : List.of("", "&status=pending")) {
            JsonNode first = ok(get(GROUP + "?x=1" + filter, t));
            assertThat(first.path("payments")).hasSize(50);
            assertThat(first.path("hasMore").asBoolean()).isTrue();
            JsonNode second = ok(get(GROUP + "?before=" + first.path("payments").get(49).path("id").asString() + filter, t));
            assertThat(second.path("hasMore").asBoolean()).isFalse();
            Set<String> seen = new HashSet<>();
            first.path("payments").forEach(p -> seen.add(p.path("id").asString()));
            second.path("payments").forEach(p -> seen.add(p.path("id").asString()));
            assertThat(seen).hasSize(53);
        }
        String reference = forTreasury(g, all.get(7)).path("payment").path("reference").asString();
        for (String s : List.of(reference, reference.replace("-", "").toLowerCase(), "pago%207")) {
            assertThat(ok(get(GROUP + "?search=" + s, t)).path("payments")).as(s).hasSize(1);
        }
        assertThat(ok(get(GROUP + "?search=mayor", t)).path("payments")).hasSize(27);
        assertThat(ok(get(GROUP + "?search=-", t)).path("payments")).isEmpty();
        problem(get(GROUP + "?status=whatever", t), 400, "invalid-request");

        JsonNode s = ok(get("/v1/kraal/payments-summary", t));
        assertThat(s.path("toPay").asInt()).isEqualTo(53);
        assertThat(s.path("toPayCents").asInt()).isEqualTo(IntStream.range(0, 53).map(i -> 100 + i).sum());
        assertThat(s.path("overdue").asInt()).isZero();
        assertThat(ok(get("/v1/kraal/payment-members", t)).path("members")).hasSize(2);
    }

    @Test
    void twenty_at_once_do_not_repeat_nor_skip_a_receipt() throws Exception {
        Group g = paying(1);
        String mother = mother(g, 0);
        List<UUID[]> all = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            UUID id = asked(g, g.families().get(0).moves(), "Pago " + i, 100, in(5));
            all.add(new UUID[] {id, proof(mother, id)});
        }
        String t = treasurer(g);
        try (ExecutorService pool = Executors.newFixedThreadPool(20)) {
            List<Callable<Integer>> work = new ArrayList<>();
            // Each one twice, and one that fails in the middle.
            all.forEach(p -> {
                work.add(() -> verify(t, p[0], p[1]).statusCode());
                work.add(() -> verify(t, p[0], p[1]).statusCode());
            });
            work.add(() -> verify(t, all.get(0)[0], all.get(1)[1]).statusCode() - 204);
            for (Future<Integer> r : pool.invokeAll(work)) {
                assertThat(r.get()).isEqualTo(200);
            }
        }
        assertThat(all("select number from treasury.receipt where tenant_id = '" + g.id() + "' order by number"))
                .isEqualTo(IntStream.rangeClosed(1, 20).mapToObj(String::valueOf).toList());
    }

    // --- Its day -----------------------------------------------------------------------------------------------

    @Test
    void it_is_overdue_by_the_groups_clock_and_told_once_but_not_if_the_proof_was_sent() throws Exception {
        Group g = paying(1);
        Family f = g.families().get(0);
        String mother = mother(g, 0);
        UUID late = asked(g, f.moves(), "Fular", 900, in(1));
        UUID sent = asked(g, f.stays(), "Camiseta", 700, in(1));
        UUID proof = proof(mother, sent);
        events();
        later(Duration.ofMinutes(4));
        send();
        assertThat(outcomes(f.mother(), "payment-requested")).contains("sent");

        goTo(in(1), MADRID, 23, 50);
        overdue.tell();
        assertThat(treasuryEvents(g, "payment-overdue")).isEmpty();
        goTo(in(1), MADRID, 9, 30);
        overdue.tell();
        overdue.tell();
        assertThat(treasuryEvents(g, "payment-overdue")).hasSize(1);
        JsonNode o = overview(mother);
        assertThat(o.path("toPay").get(0).path("overdue").asBoolean()).isTrue();
        assertThat(o.path("inReview").get(0).path("overdue").asBoolean()).isFalse();
        JsonNode page = ok(get(GROUP + "?status=overdue", treasurer(g)));
        assertThat(page.path("payments")).hasSize(1);
        assertThat(page.path("payments").get(0).path("id").asString()).isEqualTo(late.toString());

        // It is sent before the notification leaves: there is nothing left to tell.
        events();
        proof(mother, late);
        flow();
        assertThat(outcomes(f.mother(), "payment-overdue")).containsExactly("no-longer-needed");

        ok(verify(treasurer(g), sent, proof));
        flow();
        assertThat(outcomes(f.mother(), "payment-verified")).contains("sent");
        assertThat(emails.toString()).doesNotContain(IBAN);
    }

    @Test
    void the_home_and_the_summary_say_what_is_left() throws Exception {
        Group g = paying(1);
        String mother = mother(g, 0);
        UUID id = asked(g, g.families().get(0).moves(), "Fular", 900, in(5));
        String home = ok(app("GET", "/v1/family/home", mother, null)).toString();
        assertThat(home).contains("payment-to-send", "Fular", id.toString()).doesNotContain("900");
        UUID proof = proof(mother, id);
        home = ok(app("GET", "/v1/family/home", mother, null)).toString();
        assertThat(home).contains("payment-in-review").doesNotContain("payment-to-send");
        JsonNode summary = ok(get("/v1/kraal/summary", treasurer(g)));
        assertThat(summary.toString()).contains("\"payments\"").contains("in-review");
        assertThat(ok(get("/v1/kraal/summary", session(g.secretary(), g.id()))).toString()).doesNotContain("\"payments\"");
        ok(reject(treasurer(g), id, proof));
        assertThat(ok(app("GET", "/v1/family/home", mother, null)).toString()).contains("payment-rejected");
    }

    private int open(String url) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create(url)).build(), HttpResponse.BodyHandlers.ofByteArray()).statusCode();
    }

    private HttpResponse<byte[]> bytes(String path, String token) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).header("Authorization", "Bearer " + token)
                .header("Mikraal-App", "1.0.0").build(), HttpResponse.BodyHandlers.ofByteArray());
    }
}
