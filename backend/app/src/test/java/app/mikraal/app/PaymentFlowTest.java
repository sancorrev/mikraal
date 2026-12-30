package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SyntheticGroups.Adult;
import app.mikraal.app.testing.SyntheticGroups.Group;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.id.Ids;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/** Package 13. What the tests about payments share. Made-up data and account numbers (the ones the standard gives as examples). */
abstract class PaymentFlowTest extends SignupFlowTest {

    static final String MINE = "/v1/family/payments";
    static final String GROUP = "/v1/kraal/payments";
    static final String IBAN = "ES9121000418450200051332";
    static final String OTHER_IBAN = "DE89370400440532013000";

    /** As who just signed in, by the backend's clock. */
    String justSignedIn(Adult who, Group g) throws Exception {
        String token = Tokens.with(who.subject(), sid(), Map.of("amr", List.of("pwd", "otp"), "auth_time", clock.instant().getEpochSecond()));
        ok(submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + g.id() + "\"}"));
        return token;
    }

    HttpResponse<String> changeAccount(String token, UUID id, String iban) throws Exception {
        return submit("PUT", "/v1/kraal/treasury-settings/accounts/" + id, token, "{\"holder\":\"Grupo Inventado\",\"iban\":\"" + iban + "\"}");
    }

    /** With an account to transfer to. */
    Group paying(int families) throws Exception {
        Group g = group(families);
        ok(changeAccount(justSignedIn(g.treasurer(), g), Ids.newId(), IBAN));
        return g;
    }

    String treasurer(Group g) throws Exception {
        return session(g.treasurer(), g.id());
    }

    HttpResponse<String> ask(String token, UUID id, UUID member, String title, int cents, LocalDate due) throws Exception {
        return submit("POST", GROUP, token, "{\"id\":\"" + id + "\",\"memberId\":\"" + member + "\",\"title\":\"" + title + "\",\"amountCents\":"
                + cents + ",\"dueDate\":\"" + due + "\"}");
    }

    UUID asked(Group g, UUID member, String title, int cents, LocalDate due) throws Exception {
        UUID id = Ids.newId();
        ok(ask(treasurer(g), id, member, title, cents, due));
        return id;
    }

    static byte[] transfer() {
        return "%PDF-1.4\n%Transferencia inventada\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);
    }

    HttpResponse<String> startProof(String token, UUID payment, UUID proof, String mime, long size) throws Exception {
        return app("POST", MINE + "/" + payment + "/proofs", token, "{\"id\":\"" + proof + "\",\"mimeType\":\"" + mime + "\",\"size\":" + size
                + ",\"name\":\"justificante.pdf\"}");
    }

    void upload(JsonNode upload, byte[] bytes) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(upload.path("uploadUrl").asString())).PUT(HttpRequest.BodyPublishers.ofByteArray(bytes));
        upload.path("headers").properties().forEach(e -> b.header(e.getKey(), e.getValue().asString()));
        assertThat(http.send(b.build(), HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(200);
    }

    HttpResponse<String> send(String token, UUID payment, UUID proof) throws Exception {
        return app("POST", MINE + "/" + payment + "/proofs/" + proof + "/send", token, null);
    }

    /** Uploaded and sent; returns the proof. */
    UUID proof(String token, UUID payment) throws Exception {
        UUID proof = Ids.newId();
        upload(ok(startProof(token, payment, proof, "application/pdf", transfer().length)), transfer());
        ok(send(token, payment, proof));
        return proof;
    }

    HttpResponse<String> verify(String token, UUID payment, UUID proof) throws Exception {
        return submit("POST", GROUP + "/" + payment + "/verify", token, "{\"proofId\":\"" + proof + "\"}");
    }

    HttpResponse<String> reject(String token, UUID payment, UUID proof) throws Exception {
        return submit("POST", GROUP + "/" + payment + "/reject", token,
                "{\"proofId\":\"" + proof + "\",\"familyMessage\":\"No se lee la fecha\"}");
    }

    JsonNode overview(String token) throws Exception {
        return ok(app("GET", MINE, token, null));
    }

    JsonNode mine(String token, UUID payment) throws Exception {
        return ok(app("GET", MINE + "/" + payment, token, null));
    }

    JsonNode forTreasury(Group g, UUID payment) throws Exception {
        return ok(get(GROUP + "/" + payment, treasurer(g)));
    }

    static String paymentStatus(JsonNode detail) {
        return detail.path("payment").path("status").asString();
    }

    /** What is left to pay of a member, as the database has it: «position amount discount status», by day. */
    static List<String> owed(UUID member) throws Exception {
        return all("select coalesce(fee_position, 0) || ' ' || amount_cents || ' ' || discount_cents || ' ' || status from treasury.payment"
                + " where member_id = '" + member + "' order by due_date, fee_position, id");
    }

    List<String> treasuryEvents(Group g, String type) throws Exception {
        return all("select envelope::text from treasury.outbox where tenant_id = '" + g.id() + "' and envelope::text like '%" + type + "%' order by id");
    }

    /** An event as if that module of that group had published it. */
    static void forge(Group g, String module, String type, String data) throws Exception {
        UUID id = Ids.newId();
        all("insert into " + module + ".outbox (id, tenant_id, type, schema_version, next_attempt_at, envelope, created_at) values ('" + id + "', '"
                + g.id() + "', '" + type + "', 1, now() - interval '1 day', jsonb_build_object('specversion', '1.0', 'id', '" + id + "', 'type', '" + type
                + "', 'source', 'test', 'time', now()::text, 'tenantid', '" + g.id() + "', 'data', '" + data + "'::jsonb), now())");
    }
}
