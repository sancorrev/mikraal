package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.Tokens;
import app.mikraal.groups.api.DocumentFiles;
import app.mikraal.platform.clock.AdjustableClock;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.TestDatabase;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 05: documents. Every family is new (applied and admitted in the test), so nothing here changes the seed
 * families. Types created here are archived at the end of each test; the clock is reset after each test.
 */
class DocumentsTest extends IntegrationTest {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final UUID BREZO = SeedData.group("brezo");
    static final UUID DRAGO = SeedData.group("drago");
    static final UUID TROOP = SeedData.section("brezo", "troop");
    static final ZoneId MADRID = ZoneId.of("Europe/Madrid");
    static final UUID HEALTH = SeedData.groupNode("brezo").list("document_types").get(0).id("id");
    static final UUID IDENTITY = SeedData.groupNode("brezo").list("document_types").get(1).id("id");
    static final UUID IMAGE = SeedData.groupNode("brezo").list("document_types").get(2).id("id");
    static final UUID RULES = SeedData.groupNode("brezo").list("document_types").get(3).id("id");
    static final UUID HEALTH_DRAGO = SeedData.groupNode("drago").list("document_types").get(0).id("id");
    static final String ALL_RIGHTS = "[\"view\",\"documents\",\"sign\",\"pay\",\"notices\",\"pickup\"]";
    /** Made-up coordinates written inside the photo's EXIF segment, to look for them afterwards. */
    static final String LOCATION = "GPS 28.4636N 16.2518W";

    @Autowired
    Clock clock;

    @Autowired
    FileStore files;

    @Autowired
    DocumentFiles documentFiles;

    @AfterEach
    void resetClock() {
        ((AdjustableClock) clock).reset();
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    record Family(String subject, String token, UUID member, String surnames) {
    }

    static JsonNode read(HttpResponse<String> r) {
        return JSON.readTree(r.body());
    }

    HttpResponse<String> app(String method, String path, String token, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .method(method, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json))
                .header("Content-Type", "application/json").header("Mikraal-App", "1.0.0");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    String session(String key, UUID group) throws Exception {
        String token = Tokens.withSecondFactor(SeedData.subject(key), sid());
        HttpResponse<String> r = submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + group + "\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return token;
    }

    String familySession(String key, UUID group) throws Exception {
        String token = Tokens.of(SeedData.subject(key), sid());
        HttpResponse<String> r = submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + group + "\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return token;
    }

    /** A new account applies for a child in Brezo's troop and Irene admits it with the rights given. */
    Family family(String rights) throws Exception {
        String subject = UUID.randomUUID().toString();
        String email = "doc-" + subject.substring(0, 8) + "@example.com";
        String token = Tokens.with(subject, sid(), Map.of("email", email, "email_verified", true));
        HttpResponse<String> acc = submit("POST", "/v1/accounts", token,
                "{\"id\":\"" + Ids.newId() + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}");
        assertThat(acc.statusCode()).as(acc.body()).isEqualTo(201);
        String surnames = "Inventada " + subject.substring(0, 6);
        UUID id = Ids.newId();
        String draft = "{\"id\":\"" + id + "\",\"groupId\":\"" + BREZO + "\",\"forWhom\":\"child\",\"member\":{\"name\":\"Nahia\","
                + "\"surnames\":\"" + surnames + "\",\"birthDate\":\"2014-05-05\"},\"guardians\":[{\"name\":\"Madre\",\"surnames\":\""
                + surnames + "\",\"relationship\":\"mother\",\"isMe\":true}],\"emergencyContact\":{\"name\":\"Abuela\","
                + "\"phone\":\"+34 600 000 000\"}}";
        assertThat(app("POST", "/v1/family/enrollments", token, draft).statusCode()).isEqualTo(200);
        assertThat(app("POST", "/v1/family/enrollments/" + id + "/submit", token, null).statusCode()).isEqualTo(200);
        HttpResponse<String> admitted = submit("POST", "/v1/kraal/enrollments/" + id + "/admit", session("irene", BREZO),
                "{\"rights\":[{\"index\":0,\"rights\":" + rights + "}]}");
        assertThat(admitted.statusCode()).as(admitted.body()).isEqualTo(200);
        UUID member = UUID.fromString(read(admitted).path("memberId").asString());
        HttpResponse<String> set = submit("PUT", "/v1/session/context", token, "{\"groupId\":\"" + BREZO + "\"}");
        assertThat(set.statusCode()).as(set.body()).isEqualTo(200);
        return new Family(subject, token, member, surnames);
    }

    HttpResponse<String> startUpload(Family f, UUID type, UUID id, byte[] bytes, String mime, String name) throws Exception {
        return app("POST", "/v1/family/files", f.token(), "{\"id\":\"" + id + "\",\"memberId\":\"" + f.member()
                + "\",\"documentTypeId\":\"" + type + "\",\"mimeType\":\"" + mime + "\",\"size\":" + bytes.length
                + ",\"name\":\"" + name + "\"}");
    }

    /** Asks for the URL and uploads the bytes to storage, as the phone does. */
    UUID upload(Family f, UUID type, byte[] bytes, String mime, String name) throws Exception {
        UUID id = Ids.newId();
        HttpResponse<String> r = startUpload(f, type, id, bytes, mime, name);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        put(read(r), bytes);
        return id;
    }

    void put(JsonNode upload, byte[] bytes) throws Exception {
        assertThat(upload.path("method").asString()).isEqualTo("PUT");
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(upload.path("uploadUrl").asString()))
                .PUT(HttpRequest.BodyPublishers.ofByteArray(bytes));
        upload.path("headers").properties().forEach(e -> b.header(e.getKey(), e.getValue().asString()));
        HttpResponse<String> s3 = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(s3.statusCode()).as(s3.body()).isEqualTo(200);
    }

    HttpResponse<String> deliver(Family f, UUID type, UUID requestId, List<UUID> fileIds, LocalDate expiresOn) throws Exception {
        return app("POST", "/v1/family/change-requests", f.token(), "{\"id\":\"" + requestId + "\",\"memberId\":\"" + f.member()
                + "\",\"documentTypeId\":\"" + type + "\",\"fileIds\":[" + fileIds.stream().map(i -> "\"" + i + "\"")
                .collect(Collectors.joining(",")) + "]" + (expiresOn == null ? "" : ",\"expiresOn\":\"" + expiresOn + "\"") + "}");
    }

    /** Delivers a health card with one photo expiring in a year; returns the request id. */
    UUID deliverHealthCard(Family f) throws Exception {
        UUID photo = upload(f, HEALTH, jpegWithLocation(), "image/jpeg", "tarjeta.jpg");
        UUID request = Ids.newId();
        HttpResponse<String> r = deliver(f, HEALTH, request, List.of(photo), today().plusYears(1));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return request;
    }

    JsonNode document(JsonNode overview, UUID type) {
        for (JsonNode d : overview.path("documents")) {
            JsonNode t = d.has("type") ? d.path("type") : d.path("documentType");
            if (t.path("id").asString().equals(type.toString())) {
                return d;
            }
        }
        throw new AssertionError("No document " + type + " in " + overview);
    }

    JsonNode familyDocs(Family f) throws Exception {
        HttpResponse<String> r = app("GET", "/v1/family/children/" + f.member() + "/documents", f.token(), null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return read(r);
    }

    LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), MADRID);
    }

    String asOwner(UUID group, String sql) throws Exception {
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "groups_owner", "groups_owner");
             Statement s = c.createStatement()) {
            s.execute("select set_config('app.tenant_id', '" + group + "', false)");
            if (!s.execute(sql)) {
                return null;
            }
            try (ResultSet rs = s.getResultSet()) {
                return rs.next() ? rs.getString(1) : null;
            }
        }
    }

    String events(UUID group, String like) throws Exception {
        return asOwner(group, "select coalesce(string_agg(type || ' ' || envelope::text, ' ' order by type), '') from groups.outbox"
                + " where envelope::text like '%" + like + "%'");
    }

    byte[] stored(String key) {
        return CurrentContext.with(Context.system(BREZO), () -> files.exists(key) ? files.read(key) : null);
    }

    HttpResponse<byte[]> open(String url) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create(url)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
    }

    /** Package 06: the family answers the seed's two consents (image rights "yes" and the group rules). */
    void signConsents(Family f) throws Exception {
        for (UUID type : List.of(IMAGE, RULES)) {
            HttpResponse<String> t = app("GET", "/v1/family/documents/" + type + "/text?memberId=" + f.member(), f.token(), null);
            assertThat(t.statusCode()).as(t.body()).isEqualTo(200);
            JsonNode text = read(t);
            String answer = type.equals(IMAGE) ? ",\"answer\":\"yes\"" : "";
            HttpResponse<String> s = app("POST", "/v1/family/signatures", f.token(), "{\"versionId\":\"" + text.path("versionId").asString()
                    + "\",\"language\":\"" + text.path("language").asString() + "\",\"wording\":\"" + text.path("wording").asString()
                    + "\",\"sha256\":\"" + text.path("sha256").asString() + "\",\"items\":[{\"id\":\"" + Ids.newId() + "\",\"memberId\":\""
                    + f.member() + "\"" + answer + "}]}");
            assertThat(s.statusCode()).as(s.body()).isEqualTo(200);
        }
    }

    UUID createType(String token, String body) throws Exception {
        HttpResponse<String> r = submit("POST", "/v1/kraal/document-types", token, body);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return UUID.fromString(read(r).path("id").asString());
    }

    void archive(UUID type) throws Exception {
        HttpResponse<String> r = submit("PATCH", "/v1/kraal/document-types/" + type, session("marta", BREZO), "{\"archived\":true}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
    }

    static String typeBody(UUID id, String category, String reviewer, String validity, boolean mandatory) {
        return "{\"id\":\"" + id + "\",\"name\":\"Inventado " + id.toString().substring(0, 6) + "\",\"explanation\":\"Prueba\","
                + "\"documentClass\":\"provide\",\"category\":\"" + category + "\",\"appliesTo\":{\"allSections\":false,\"sectionIds\":[\""
                + TROOP + "\"]},\"reviewer\":\"" + reviewer + "\",\"validity\":\"" + validity + "\",\"mandatory\":" + mandatory + "}";
    }

    // --- made-up files ---

    static byte[] jpeg() throws Exception {
        BufferedImage img = new BufferedImage(64, 40, BufferedImage.TYPE_INT_RGB);
        for (int x = 0; x < 64; x++) {
            for (int y = 0; y < 40; y++) {
                img.setRGB(x, y, (x * 4) << 16 | (y * 6) << 8);
            }
        }
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", o);
        return o.toByteArray();
    }

    /** A JPEG with an EXIF segment carrying a made-up location, like a phone photo. */
    static byte[] jpegWithLocation() throws Exception {
        byte[] j = jpeg();
        byte[] gps = LOCATION.getBytes(StandardCharsets.US_ASCII);
        ByteArrayOutputStream tiff = new ByteArrayOutputStream();
        tiff.writeBytes(new byte[] {'I', 'I', 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0});
        tiff.writeBytes(gps);
        byte[] t = tiff.toByteArray();
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        o.write(0xFF);
        o.write(0xD8);
        int len = 2 + 6 + t.length;
        o.writeBytes(new byte[] {(byte) 0xFF, (byte) 0xE1, (byte) (len >> 8), (byte) len});
        o.writeBytes("Exif\0\0".getBytes(StandardCharsets.US_ASCII));
        o.writeBytes(t);
        o.write(j, 2, j.length - 2);
        return o.toByteArray();
    }

    static byte[] pdf() {
        return "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);
    }

    /** The first bytes of a Windows executable, renamed to .pdf. */
    static byte[] executable() {
        byte[] b = new byte[512];
        b[0] = 'M';
        b[1] = 'Z';
        b[60] = (byte) 0x80;
        return b;
    }

    static boolean contains(byte[] haystack, String needle) {
        return new String(haystack, StandardCharsets.ISO_8859_1).contains(needle);
    }

    // --- Acceptance criteria ----------------------------------------------------------------------------------

    @Test
    void delivering_a_health_card_with_a_photo_takes_little_and_the_stored_photo_has_no_location() throws Exception {
        Family f = family(ALL_RIGHTS);
        JsonNode before = familyDocs(f);
        JsonNode card = document(before, HEALTH);
        assertThat(card.path("status").asString()).isEqualTo("missing");
        assertThat(card.path("actionNeeded").asBoolean()).isTrue();
        assertThat(card.path("counts").asBoolean()).isTrue();
        assertThat(document(before, IDENTITY).path("counts").asBoolean()).isFalse();
        assertThat(before.path("upToDate").asInt()).isZero();
        // The health card and, since package 06, the two consents of the seed (mandatory, every section).
        assertThat(before.path("total").asInt()).isEqualTo(3);
        assertThat(document(before, IMAGE).path("counts").asBoolean()).isTrue();
        assertThat(document(before, RULES).path("counts").asBoolean()).isTrue();

        long start = System.nanoTime();
        byte[] photo = jpegWithLocation();
        assertThat(contains(photo, LOCATION)).isTrue();
        UUID file = upload(f, HEALTH, photo, "image/jpeg", "../IMG 0001\\u0007.jpg");
        UUID request = Ids.newId();
        HttpResponse<String> sent = deliver(f, HEALTH, request, List.of(file), today().plusYears(1));
        long elapsed = Duration.ofNanos(System.nanoTime() - start).toMillis();
        assertThat(sent.statusCode()).as(sent.body()).isEqualTo(200);
        assertThat(elapsed).as("upload and delivery, in ms").isLessThan(60_000);
        JsonNode cr = read(sent);
        assertThat(cr.path("status").asString()).isEqualTo("submitted");
        JsonNode stored = cr.path("submitted").path("files").get(0);
        assertThat(stored.path("name").asString()).isEqualTo("IMG 0001.jpg");
        assertThat(stored.path("mimeType").asString()).isEqualTo("image/jpeg");
        assertThat(document(familyDocs(f), HEALTH).path("status").asString()).isEqualTo("in-review");

        // In storage: encrypted, under its id, and the upload is gone.
        byte[] raw = stored("documents/" + file);
        assertThat(raw).isNotNull();
        assertThat(raw[0] & 0xFF).isNotEqualTo(0xFF);
        assertThat(contains(raw, LOCATION)).isFalse();
        assertThat(stored("uploads/" + file)).isNull();
        // Opened by the section coordinator: a JPEG without the location.
        String irene = session("irene", BREZO);
        HttpResponse<String> link = get("/v1/kraal/files/" + file + "/link", irene);
        assertThat(link.statusCode()).as(link.body()).isEqualTo(200);
        HttpResponse<byte[]> opened = open(read(link).path("url").asString());
        assertThat(opened.statusCode()).isEqualTo(200);
        assertThat(opened.headers().firstValue("Content-Type")).hasValue("image/jpeg");
        assertThat(opened.headers().firstValue("Cache-Control")).hasValueSatisfying(v -> assertThat(v).contains("no-store"));
        assertThat(contains(opened.body(), LOCATION)).isFalse();
        BufferedImage img = ImageIO.read(new ByteArrayInputStream(opened.body()));
        assertThat(img.getWidth()).isEqualTo(64);
        // Opening a medical document is audited; the event carries identifiers only.
        try (Connection c = DriverManager.getConnection(TestDatabase.url(), "platform_owner", "platform_owner");
             Statement s = c.createStatement()) {
            s.execute("select set_config('app.tenant_id', '" + BREZO + "', false)");
            try (ResultSet rs = s.executeQuery("select count(*) from platform.audit where data = 'document.medical'"
                    + " and action = 'read' and subject_id = '" + f.member() + "' and account_id is not null")) {
                rs.next();
                assertThat(rs.getInt(1)).isEqualTo(1);
            }
        }
        String events = events(BREZO, request.toString());
        assertThat(events).contains("groups.change-request-submitted.v1").contains(f.member().toString())
                .doesNotContain("IMG").doesNotContain("Tarjeta").doesNotContain(f.surnames());
    }

    @Test
    void while_a_new_delivery_is_reviewed_the_approved_version_stays_current() throws Exception {
        Family f = family(ALL_RIGHTS);
        String irene = session("irene", BREZO);
        UUID first = deliverHealthCard(f);
        JsonNode approved = read(submit("POST", "/v1/kraal/change-requests/" + first + "/approve", irene, null));
        assertThat(approved.path("request").path("status").asString()).isEqualTo("approved");
        JsonNode docs = familyDocs(f);
        assertThat(document(docs, HEALTH).path("status").asString()).isEqualTo("up-to-date");
        assertThat(docs.path("upToDate").asInt()).isEqualTo(1);

        UUID page = upload(f, HEALTH, pdf(), "application/pdf", "nueva.pdf");
        UUID second = Ids.newId();
        assertThat(deliver(f, HEALTH, second, List.of(page), today().plusYears(2)).statusCode()).isEqualTo(200);
        JsonNode card = document(familyDocs(f), HEALTH);
        assertThat(card.path("status").asString()).isEqualTo("up-to-date");
        assertThat(card.path("expiresOn").asString()).isEqualTo(today().plusYears(1).toString());
        assertThat(card.path("openRequest").path("id").asString()).isEqualTo(second.toString());
        // The kraal compares: the current one is the first.
        JsonNode review = read(get("/v1/kraal/change-requests/" + second, irene));
        assertThat(review.path("summary").path("replacesCurrent").asBoolean()).isTrue();
        assertThat(review.path("summary").path("documentStatus").asString()).isEqualTo("up-to-date");
        assertThat(review.path("current").path("content").path("expiresOn").asString()).isEqualTo(today().plusYears(1).toString());
        assertThat(review.path("request").path("submitted").path("expiresOn").asString()).isEqualTo(today().plusYears(2).toString());
        assertThat(review.path("request").path("submittedBy").path("name").asString()).isEqualTo("Madre");
        JsonNode member = read(get("/v1/kraal/members/" + f.member() + "/documents", irene));
        JsonNode block = document(member, HEALTH);
        assertThat(block.path("status").asString()).isEqualTo("up-to-date");
        assertThat(block.path("pendingReview").asBoolean()).isTrue();
        assertThat(block.path("current").path("expiresOn").asString()).isEqualTo(today().plusYears(1).toString());

        assertThat(submit("POST", "/v1/kraal/change-requests/" + second + "/approve", irene, null).statusCode()).isEqualTo(200);
        assertThat(document(familyDocs(f), HEALTH).path("expiresOn").asString()).isEqualTo(today().plusYears(2).toString());
        // Two versions, one current: the old one was closed, not overwritten.
        assertThat(asOwner(BREZO, "select count(*) from groups.document_version where member_id = '" + f.member() + "'")).isEqualTo("2");
        assertThat(asOwner(BREZO, "select count(*) from groups.document_version where member_id = '" + f.member()
                + "' and valid_to is null")).isEqualTo("1");
        JsonNode detail = read(app("GET", "/v1/family/children/" + f.member() + "/documents/" + HEALTH, f.token(), null));
        assertThat(detail.path("history").size()).isEqualTo(2);
        assertThat(detail.path("reviewer").asString()).isEqualTo("section_coordinator");
        assertThat(values(detail.path("visibleTo"))).containsExactly("section_coordinator", "group_coordinator");
        assertThat(detail.path("current").path("outcome").asString()).isEqualTo("approved");
    }

    @Test
    void two_people_resolving_the_same_request_at_once_only_the_first_counts() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID request = deliverHealthCard(f);
        String irene = session("irene", BREZO);
        String marta = session("marta", BREZO);
        CountDownLatch go = new CountDownLatch(1);
        CompletableFuture<HttpResponse<String>> a = CompletableFuture.supplyAsync(() -> {
            try {
                go.await();
                return submit("POST", "/v1/kraal/change-requests/" + request + "/approve", irene, null);
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        });
        CompletableFuture<HttpResponse<String>> b = CompletableFuture.supplyAsync(() -> {
            try {
                go.await();
                return submit("POST", "/v1/kraal/change-requests/" + request + "/reject", marta, "{\"familyMessage\":\"Borrosa\"}");
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        });
        go.countDown();
        List<Integer> codes = List.of(a.get().statusCode(), b.get().statusCode());
        assertThat(codes).containsExactlyInAnyOrder(200, 409);
        HttpResponse<String> loser = a.get().statusCode() == 409 ? a.get() : b.get();
        problem(loser, 409, "change-request-already-resolved");
        assertThat(asOwner(BREZO, "select count(*) from groups.outbox where type = 'groups.change-request-resolved.v1'"
                + " and envelope::text like '%" + request + "%'")).isEqualTo("1");
        String status = asOwner(BREZO, "select status from groups.change_request where id = '" + request + "'");
        assertThat(asOwner(BREZO, "select count(*) from groups.document_version where change_request_id = '" + request + "'"))
                .isEqualTo("approved".equals(status) ? "1" : "0");
    }

    @Test
    void the_secretary_can_neither_see_open_nor_approve_a_health_card_not_even_with_the_direct_link() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID request = deliverHealthCard(f);
        String pablo = session("pablo", BREZO);
        String irene = session("irene", BREZO);
        UUID file = UUID.fromString(read(get("/v1/kraal/change-requests/" + request, irene)).path("request").path("submitted")
                .path("files").get(0).path("id").asString());
        assertThat(values(read(get("/v1/kraal/change-requests", pablo)).path("changeRequests"), "id")).doesNotContain(request.toString());
        problem(get("/v1/kraal/change-requests/" + request, pablo), 404, "not-found");
        problem(submit("POST", "/v1/kraal/change-requests/" + request + "/approve", pablo, null), 404, "not-found");
        problem(submit("POST", "/v1/kraal/change-requests/" + request + "/adjust", pablo, "{\"fileIds\":[\"" + file + "\"]}"), 404, "not-found");
        problem(submit("POST", "/v1/kraal/change-requests/" + request + "/reject", pablo, "{\"familyMessage\":\"No\"}"), 404, "not-found");
        problem(get("/v1/kraal/files/" + file + "/link", pablo), 404, "not-found");
        // In the member's record, the secretary sees the state but not the files nor the request.
        JsonNode block = document(read(get("/v1/kraal/members/" + f.member() + "/documents", pablo)), HEALTH);
        assertThat(block.path("status").asString()).isEqualTo("in-review");
        assertThat(block.has("openRequestId")).isFalse();
        assertThat(block.has("current")).isFalse();
        // The section's scouter does not review either.
        String raul = session("raul", BREZO);
        problem(get("/v1/kraal/change-requests/" + request, raul), 404, "not-found");
        problem(get("/v1/kraal/files/" + file + "/link", raul), 404, "not-found");
        // Administrative documents go to the secretary, and the section coordination does not see them.
        UUID id = upload(f, IDENTITY, pdf(), "application/pdf", "dni.pdf");
        UUID idRequest = Ids.newId();
        assertThat(deliver(f, IDENTITY, idRequest, List.of(id), null).statusCode()).isEqualTo(200);
        assertThat(values(read(get("/v1/kraal/change-requests", pablo)).path("changeRequests"), "id")).contains(idRequest.toString());
        problem(get("/v1/kraal/change-requests/" + idRequest, irene), 404, "not-found");
        assertThat(submit("POST", "/v1/kraal/change-requests/" + idRequest + "/approve", pablo, null).statusCode()).isEqualTo(200);
        // The health card is still waiting for its reviewer.
        assertThat(asOwner(BREZO, "select status from groups.change_request where id = '" + request + "'")).isEqualTo("submitted");
    }

    @Test
    void an_executable_renamed_to_pdf_is_rejected_and_its_upload_is_deleted() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID file = upload(f, IDENTITY, executable(), "application/pdf", "factura.pdf");
        JsonNode p = problem(deliver(f, IDENTITY, Ids.newId(), List.of(file), null), 415, "file-type-not-allowed");
        assertThat(p.path("allowed").toString()).contains("application/pdf");
        assertThat(asOwner(BREZO, "select status from groups.document_file where id = '" + file + "'")).isEqualTo("rejected");
        assertThat(stored("uploads/" + file)).isNull();
        assertThat(stored("documents/" + file)).isNull();
        // It is not accepted again; nothing was saved.
        problem(deliver(f, IDENTITY, Ids.newId(), List.of(file), null), 409, "file-not-available");
        problem(startUpload(f, IDENTITY, file, executable(), "application/pdf", "factura.pdf"), 409, "file-not-available");
        assertThat(asOwner(BREZO, "select count(*) from groups.change_request where member_id = '" + f.member() + "'")).isEqualTo("0");
        // Declared types and sizes outside the limits are refused before uploading.
        problem(startUpload(f, IDENTITY, Ids.newId(), executable(), "application/x-msdownload", "setup.exe"), 415, "file-type-not-allowed");
        problem(startUpload(f, IDENTITY, Ids.newId(), executable(), "image/heic", "foto.heic"), 415, "file-type-not-allowed");
        HttpResponse<String> big = app("POST", "/v1/family/files", f.token(), "{\"id\":\"" + Ids.newId() + "\",\"memberId\":\""
                + f.member() + "\",\"documentTypeId\":\"" + IDENTITY + "\",\"mimeType\":\"application/pdf\",\"size\":10485761,"
                + "\"name\":\"grande.pdf\"}");
        assertThat(problem(big, 413, "file-too-large").path("maxBytes").asLong()).isEqualTo(10485760L);
        // A file whose upload never arrived.
        UUID missing = Ids.newId();
        assertThat(startUpload(f, IDENTITY, missing, pdf(), "application/pdf", "x.pdf").statusCode()).isEqualTo(200);
        problem(deliver(f, IDENTITY, Ids.newId(), List.of(missing), null), 409, "file-not-uploaded");
    }

    @Test
    void an_expired_or_altered_link_does_not_open_the_file() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID file = upload(f, HEALTH, jpeg(), "image/jpeg", "t.jpg");
        assertThat(deliver(f, HEALTH, Ids.newId(), List.of(file), today().plusYears(1)).statusCode()).isEqualTo(200);
        HttpResponse<String> link = app("GET", "/v1/family/files/" + file + "/link", f.token(), null);
        assertThat(link.statusCode()).as(link.body()).isEqualTo(200);
        String url = read(link).path("url").asString();
        assertThat(url).contains("/v1/files/content?token=");
        assertThat(open(url).statusCode()).isEqualTo(200);
        String token = url.substring(url.indexOf("token=") + 6);
        char c = token.charAt(5);
        HttpResponse<String> altered = get("/v1/files/content?token=" + token.substring(0, 5) + (c == 'A' ? 'B' : 'A') + token.substring(6), null);
        problem(altered, 403, "link-expired");
        ((AdjustableClock) clock).set(clock.instant().plus(Duration.ofMinutes(6)));
        problem(get("/v1/files/content?token=" + token, null), 403, "link-expired");
    }

    @Test
    void retrying_after_a_dropped_connection_leaves_a_single_request_and_a_new_one_replaces_the_open_one() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID page = upload(f, HEALTH, jpeg(), "image/jpeg", "a.jpg");
        UUID request = Ids.newId();
        LocalDate expiry = today().plusYears(1);
        // The upload URL can be asked for again with the same id.
        assertThat(startUpload(f, HEALTH, page, jpeg(), "image/jpeg", "a.jpg").statusCode()).isEqualTo(200);
        CompletableFuture<HttpResponse<String>> one = CompletableFuture.supplyAsync(() -> call(() -> deliver(f, HEALTH, request, List.of(page), expiry)));
        CompletableFuture<HttpResponse<String>> two = CompletableFuture.supplyAsync(() -> call(() -> deliver(f, HEALTH, request, List.of(page), expiry)));
        assertThat(one.get().statusCode()).as(one.get().body()).isEqualTo(200);
        assertThat(two.get().statusCode()).as(two.get().body()).isEqualTo(200);
        assertThat(deliver(f, HEALTH, request, List.of(page), expiry).statusCode()).isEqualTo(200);
        assertThat(asOwner(BREZO, "select count(*) from groups.change_request where member_id = '" + f.member() + "'")).isEqualTo("1");
        assertThat(asOwner(BREZO, "select count(*) from groups.outbox where type = 'groups.change-request-submitted.v1'"
                + " and envelope::text like '%" + request + "%'")).isEqualTo("1");
        // The same id for another document is a conflict.
        problem(deliver(f, IDENTITY, request, List.of(page), null), 409, "conflict");
        // A new delivery withdraws the open one.
        UUID page2 = upload(f, HEALTH, jpeg(), "image/jpeg", "b.jpg");
        UUID second = Ids.newId();
        assertThat(deliver(f, HEALTH, second, List.of(page2), expiry).statusCode()).isEqualTo(200);
        assertThat(asOwner(BREZO, "select status || ' ' || replaced_by from groups.change_request where id = '" + request + "'"))
                .isEqualTo("withdrawn " + second);
        assertThat(events(BREZO, request.toString())).contains("groups.change-request-resolved.v1").contains("withdrawn");
        // A page already used by another request cannot be reused.
        problem(deliver(f, HEALTH, Ids.newId(), List.of(page), expiry), 409, "file-not-available");
        // The family withdraws the open one; repeating it is harmless; once withdrawn, it cannot be approved.
        HttpResponse<String> w = app("POST", "/v1/family/change-requests/" + second + "/withdraw", f.token(), null);
        assertThat(read(w).path("status").asString()).isEqualTo("withdrawn");
        assertThat(app("POST", "/v1/family/change-requests/" + second + "/withdraw", f.token(), null).statusCode()).isEqualTo(200);
        JsonNode p = problem(submit("POST", "/v1/kraal/change-requests/" + second + "/approve", session("irene", BREZO), null),
                409, "change-request-already-resolved");
        assertThat(p.path("changeRequestStatus").asString()).isEqualTo("withdrawn");
        assertThat(document(familyDocs(f), HEALTH).path("status").asString()).isEqualTo("missing");
    }

    @Test
    void on_the_expiry_day_in_the_group_time_zone_the_document_turns_expired_without_anyone_touching_it() throws Exception {
        Family f = family(ALL_RIGHTS);
        LocalDate expiry = today().plusDays(40);
        UUID file = upload(f, HEALTH, jpeg(), "image/jpeg", "t.jpg");
        UUID request = Ids.newId();
        assertThat(deliver(f, HEALTH, request, List.of(file), expiry).statusCode()).isEqualTo(200);
        assertThat(submit("POST", "/v1/kraal/change-requests/" + request + "/approve", session("irene", BREZO), null).statusCode())
                .isEqualTo(200);
        assertThat(document(familyDocs(f), HEALTH).path("status").asString()).isEqualTo("up-to-date");
        AdjustableClock c = (AdjustableClock) clock;
        c.set(expiry.minusDays(30).atTime(LocalTime.NOON).atZone(MADRID).toInstant());
        assertThat(document(familyDocs(f), HEALTH).path("status").asString()).isEqualTo("expiring-soon");
        // 23:30 the day before in Madrid: still not expired.
        c.set(expiry.minusDays(1).atTime(23, 30).atZone(MADRID).toInstant());
        assertThat(document(familyDocs(f), HEALTH).path("status").asString()).isEqualTo("expiring-soon");
        // 00:30 of the expiry day in Madrid, still the day before in UTC: expired.
        c.set(expiry.atTime(0, 30).atZone(MADRID).toInstant());
        assertThat(LocalDate.ofInstant(clock.instant(), ZoneId.of("UTC"))).isEqualTo(expiry.minusDays(1));
        JsonNode card = document(familyDocs(f), HEALTH);
        assertThat(card.path("status").asString()).isEqualTo("expired");
        assertThat(card.path("actionNeeded").asBoolean()).isTrue();
        assertThat(document(read(get("/v1/kraal/members/" + f.member() + "/documents", session("irene", BREZO))), HEALTH)
                .path("status").asString()).isEqualTo("expired");
        // A new delivery under review does not hide that the current one expired.
        UUID file2 = upload(f, HEALTH, jpeg(), "image/jpeg", "t2.jpg");
        assertThat(deliver(f, HEALTH, Ids.newId(), List.of(file2), expiry.plusYears(1)).statusCode()).isEqualTo(200);
        card = document(familyDocs(f), HEALTH);
        assertThat(card.path("status").asString()).isEqualTo("expired");
        assertThat(card.has("openRequest")).isTrue();
        // An expiry date of today or earlier is not accepted; a type without expiry does not take one.
        UUID file3 = upload(f, HEALTH, jpeg(), "image/jpeg", "t3.jpg");
        problem(deliver(f, HEALTH, Ids.newId(), List.of(file3), expiry), 400, "document-already-expired");
        problem(deliver(f, HEALTH, Ids.newId(), List.of(file3), null), 400, "expiry-date-required");
        UUID id = upload(f, IDENTITY, pdf(), "application/pdf", "d.pdf");
        problem(deliver(f, IDENTITY, Ids.newId(), List.of(id), expiry.plusYears(1)), 400, "expiry-date-required");
    }

    // --- Rules ------------------------------------------------------------------------------------------------

    @Test
    void adjusting_keeps_what_the_family_sent_and_rejecting_shows_the_reason_as_written() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID front = upload(f, HEALTH, jpeg(), "image/jpeg", "delante.jpg");
        UUID back = upload(f, HEALTH, pdf(), "application/pdf", "detras.pdf");
        UUID request = Ids.newId();
        assertThat(deliver(f, HEALTH, request, List.of(front, back), today().plusYears(3)).statusCode()).isEqualTo(200);
        String irene = session("irene", BREZO);
        // Only pages that were sent.
        problem(submit("POST", "/v1/kraal/change-requests/" + request + "/adjust", irene, "{\"fileIds\":[\"" + Ids.newId() + "\"],"
                + "\"expiresOn\":\"" + today().plusYears(2) + "\"}"), 400, "invalid-request");
        HttpResponse<String> adj = submit("POST", "/v1/kraal/change-requests/" + request + "/adjust", irene,
                "{\"fileIds\":[\"" + front + "\"],\"expiresOn\":\"" + today().plusYears(2) + "\",\"familyMessage\":\"La fecha era otra\"}");
        assertThat(adj.statusCode()).as(adj.body()).isEqualTo(200);
        JsonNode detail = read(app("GET", "/v1/family/children/" + f.member() + "/documents/" + HEALTH, f.token(), null));
        JsonNode last = detail.path("history").get(0);
        assertThat(last.path("status").asString()).isEqualTo("adjusted");
        assertThat(last.path("submitted").path("files").size()).isEqualTo(2);
        assertThat(last.path("submitted").path("expiresOn").asString()).isEqualTo(today().plusYears(3).toString());
        assertThat(last.path("result").path("files").size()).isEqualTo(1);
        assertThat(last.path("result").path("expiresOn").asString()).isEqualTo(today().plusYears(2).toString());
        assertThat(last.path("familyMessage").asString()).isEqualTo("La fecha era otra");
        assertThat(detail.path("current").path("outcome").asString()).isEqualTo("adjusted");
        assertThat(last.has("resolvedBy")).isFalse();

        UUID again = upload(f, HEALTH, jpeg(), "image/jpeg", "otra.jpg");
        UUID second = Ids.newId();
        assertThat(deliver(f, HEALTH, second, List.of(again), today().plusYears(4)).statusCode()).isEqualTo(200);
        problem(submit("POST", "/v1/kraal/change-requests/" + second + "/reject", irene, "{\"familyMessage\":\" \"}"), 400, "invalid-request");
        assertThat(submit("POST", "/v1/kraal/change-requests/" + second + "/reject", irene,
                "{\"familyMessage\":\"No se lee el número, ¿puedes repetirla?\"}").statusCode()).isEqualTo(200);
        JsonNode card = document(familyDocs(f), HEALTH);
        assertThat(card.path("status").asString()).isEqualTo("up-to-date");
        assertThat(card.path("lastRejected").path("familyMessage").asString()).isEqualTo("No se lee el número, ¿puedes repetirla?");
        assertThat(card.has("openRequest")).isFalse();
        assertThat(events(BREZO, second.toString())).contains("rejected").doesNotContain("número");
    }

    @Test
    void the_family_needs_the_documents_right_to_deliver_and_view_health_to_open_a_medical_file() throws Exception {
        Family viewer = family("[\"view\"]");
        problem(startUpload(viewer, HEALTH, Ids.newId(), pdf(), "application/pdf", "x.pdf"), 403, "missing-right");
        assertThat(familyDocs(viewer).path("documents").size()).isGreaterThan(0);
        Family uploader = family("[\"documents\"]");
        UUID file = upload(uploader, HEALTH, jpeg(), "image/jpeg", "x.jpg");
        assertThat(deliver(uploader, HEALTH, Ids.newId(), List.of(file), today().plusYears(1)).statusCode()).isEqualTo(200);
        // Delivers and sees the list, but without the right to view the record does not open a medical file.
        assertThat(familyDocs(uploader).path("total").asInt()).isEqualTo(3);
        JsonNode p = problem(app("GET", "/v1/family/files/" + file + "/link", uploader.token(), null), 403, "missing-right");
        assertThat(p.path("right").asString()).isEqualTo("view");
        Family nothing = family("[\"notices\"]");
        problem(app("GET", "/v1/family/children/" + nothing.member() + "/documents", nothing.token(), null), 403, "missing-right");
        // Someone else's child answers like a missing one, everywhere.
        Family other = family(ALL_RIGHTS);
        problem(app("GET", "/v1/family/children/" + uploader.member() + "/documents", other.token(), null), 404, "not-found");
        problem(app("GET", "/v1/family/children/" + uploader.member() + "/documents/" + HEALTH, other.token(), null), 404, "not-found");
        problem(app("GET", "/v1/family/files/" + file + "/link", other.token(), null), 404, "not-found");
        problem(startUpload(new Family(other.subject(), other.token(), uploader.member(), ""), HEALTH, Ids.newId(), pdf(),
                "application/pdf", "x.pdf"), 404, "not-found");
        problem(deliver(new Family(other.subject(), other.token(), uploader.member(), ""), HEALTH, Ids.newId(), List.of(file),
                today().plusYears(1)), 404, "not-found");
        // The adult holder sees their own documents; someone without a record of their own gets not-a-holder.
        String sofia = familySession("sofia", BREZO);
        HttpResponse<String> mine = app("GET", "/v1/family/me/documents", sofia, null);
        assertThat(mine.statusCode()).as(mine.body()).isEqualTo(200);
        assertThat(read(mine).path("memberId").asString()).isEqualTo(SeedData.person("brezo", "sofia").toString());
        assertThat(app("GET", "/v1/family/me/documents/" + HEALTH, sofia, null).statusCode()).isEqualTo(200);
        problem(app("GET", "/v1/family/me/documents", other.token(), null), 404, "not-a-holder");
    }

    @Test
    void document_types_are_managed_by_the_secretary_and_changing_one_does_not_alter_what_was_delivered() throws Exception {
        String pablo = session("pablo", BREZO);
        String irene = session("irene", BREZO);
        UUID medical = Ids.newId();
        UUID admin = Ids.newId();
        try {
            problem(submit("POST", "/v1/kraal/document-types", pablo, typeBody(medical, "medical", "secretary", "round", true)),
                    400, "reviewer-not-allowed");
            problem(submit("POST", "/v1/kraal/document-types", irene, typeBody(medical, "medical", "section_coordinator", "round", true)),
                    403, "forbidden");
            assertThat(createType(pablo, typeBody(medical, "medical", "section_coordinator", "round", true))).isEqualTo(medical);
            // Idempotent by id.
            assertThat(createType(pablo, typeBody(medical, "medical", "section_coordinator", "round", true))).isEqualTo(medical);
            assertThat(createType(pablo, typeBody(admin, "administrative", "secretary", "permanent", false))).isEqualTo(admin);
            // Raúl (scouter) lists them; families do not reach the kraal API.
            assertThat(values(read(get("/v1/kraal/document-types", session("raul", BREZO))).path("types"), "id"))
                    .contains(medical.toString(), HEALTH.toString());
            problem(get("/v1/kraal/document-types", Tokens.of(SeedData.subject("ana"), sid())), 403, "second-factor-required");

            Family f = family(ALL_RIGHTS);
            JsonNode docs = familyDocs(f);
            assertThat(document(docs, medical).path("status").asString()).isEqualTo("missing");
            assertThat(docs.path("total").asInt()).isEqualTo(4);
            UUID page = upload(f, medical, pdf(), "application/pdf", "informe.pdf");
            UUID request = Ids.newId();
            assertThat(deliver(f, medical, request, List.of(page), null).statusCode()).isEqualTo(200);
            // The type changes reviewer and validity: the request under review keeps its own.
            HttpResponse<String> patched = submit("PATCH", "/v1/kraal/document-types/" + medical, pablo,
                    "{\"reviewer\":\"group_coordinator\",\"name\":\"Informe inventado\"}");
            assertThat(patched.statusCode()).as(patched.body()).isEqualTo(200);
            assertThat(read(patched).path("version").asLong()).isEqualTo(2);
            problem(submit("PATCH", "/v1/kraal/document-types/" + medical, pablo, "{\"reviewer\":\"secretary\"}"), 400, "reviewer-not-allowed");
            assertThat(get("/v1/kraal/change-requests/" + request, irene).statusCode()).isEqualTo(200);
            assertThat(submit("POST", "/v1/kraal/change-requests/" + request + "/approve", irene, null).statusCode()).isEqualTo(200);
            assertThat(document(familyDocs(f), medical).path("status").asString()).isEqualTo("up-to-date");
            // Archived: families stop seeing it; it is still in the catalog with archived=true.
            archive(medical);
            assertThat(familyDocs(f).path("documents").toString()).doesNotContain(medical.toString());
            assertThat(read(get("/v1/kraal/document-types", pablo)).path("types").toString()).doesNotContain(medical.toString());
            assertThat(read(get("/v1/kraal/document-types?archived=true", pablo)).path("types").toString()).contains(medical.toString());
            problem(startUpload(f, medical, Ids.newId(), pdf(), "application/pdf", "x.pdf"), 409, "document-type-archived");
        } finally {
            archive(medical);
            archive(admin);
        }
    }

    @Test
    void requesting_a_document_makes_it_count_for_the_family_and_the_roster_filters_pending_documentation() throws Exception {
        Family f = family(ALL_RIGHTS);
        String pablo = session("pablo", BREZO);
        String irene = session("irene", BREZO);
        // The roster filter: the new member has the health card pending.
        JsonNode pending = read(get("/v1/kraal/members?documents=pending", pablo)).path("members");
        JsonNode row = null;
        for (JsonNode m : pending) {
            if (m.path("id").asString().equals(f.member().toString())) {
                row = m;
            }
        }
        assertThat(row).isNotNull();
        assertThat(row.path("pendingDocuments").asInt()).isEqualTo(3);
        problem(get("/v1/kraal/members?documents=whatever", pablo), 400, "invalid-request");

        UUID requestId = Ids.newId();
        String body = "{\"id\":\"" + requestId + "\",\"documentTypeId\":\"" + IDENTITY + "\",\"memberIds\":[\"" + f.member() + "\"]}";
        // The identity document is reviewed by the secretary: the section coordination cannot request it.
        problem(submit("POST", "/v1/kraal/document-requests", irene, body), 404, "not-found");
        HttpResponse<String> requested = submit("POST", "/v1/kraal/document-requests", pablo, body);
        assertThat(requested.statusCode()).as(requested.body()).isEqualTo(200);
        assertThat(submit("POST", "/v1/kraal/document-requests", pablo, body).statusCode()).isEqualTo(200);
        assertThat(asOwner(BREZO, "select count(*) from groups.outbox where type = 'groups.document-requested.v1'"
                + " and envelope::text like '%" + requestId + "%'")).isEqualTo("1");
        JsonNode docs = familyDocs(f);
        assertThat(document(docs, IDENTITY).path("requested").asBoolean()).isTrue();
        assertThat(document(docs, IDENTITY).path("actionNeeded").asBoolean()).isTrue();
        assertThat(docs.path("total").asInt()).isEqualTo(4);
        // All or nothing: with a Drago member in the list nothing is requested.
        String mixed = "{\"id\":\"" + Ids.newId() + "\",\"documentTypeId\":\"" + IDENTITY + "\",\"memberIds\":[\"" + f.member()
                + "\",\"" + SeedData.person("drago", "noa") + "\"]}";
        problem(submit("POST", "/v1/kraal/document-requests", pablo, mixed), 404, "not-found");

        UUID card = deliverHealthCard(f);
        assertThat(submit("POST", "/v1/kraal/change-requests/" + card + "/approve", irene, null).statusCode()).isEqualTo(200);
        UUID id = upload(f, IDENTITY, pdf(), "application/pdf", "dni.pdf");
        UUID idReq = Ids.newId();
        assertThat(deliver(f, IDENTITY, idReq, List.of(id), null).statusCode()).isEqualTo(200);
        assertThat(submit("POST", "/v1/kraal/change-requests/" + idReq + "/approve", pablo, null).statusCode()).isEqualTo(200);
        assertThat(familyDocs(f).path("upToDate").asInt()).isEqualTo(2);
        assertThat(read(get("/v1/kraal/members?documents=pending", pablo)).path("members").toString()).contains(f.member().toString());
        signConsents(f);
        assertThat(familyDocs(f).path("upToDate").asInt()).isEqualTo(4);
        assertThat(read(get("/v1/kraal/members?documents=pending", pablo)).path("members").toString()).doesNotContain(f.member().toString());
        // The secretary sees the identity document's files; the health card's, not.
        JsonNode block = read(get("/v1/kraal/members/" + f.member() + "/documents", pablo));
        assertThat(document(block, IDENTITY).has("current")).isTrue();
        assertThat(document(block, HEALTH).has("current")).isFalse();
    }

    @Test
    void asking_several_reaches_only_whoever_still_needs_the_document() throws Exception {
        Family delivered = family(ALL_RIGHTS);
        Family missing = family(ALL_RIGHTS);
        String irene = session("irene", BREZO);
        String pablo = session("pablo", BREZO);
        String both = members(delivered.member(), missing.member());
        assertThat(option(irene, both, HEALTH)).isEqualTo(new Option(Set.of(delivered.member(), missing.member()), Set.of()));

        // In review it is the group's turn: that family is not asked again.
        UUID card = deliverHealthCard(delivered);
        assertThat(option(irene, both, HEALTH)).isEqualTo(new Option(Set.of(missing.member()), Set.of(delivered.member())));
        UUID id = Ids.newId();
        for (int i = 0; i < 2; i++) {
            HttpResponse<String> asked = askFor(irene, id, HEALTH, both);
            assertThat(asked.statusCode()).as(asked.body()).isEqualTo(200);
            assertThat(values(read(asked).path("memberIds"))).containsExactly(missing.member().toString());
            assertThat(values(read(asked).path("settledMemberIds"))).containsExactly(delivered.member().toString());
        }
        assertThat(events(BREZO, id.toString())).contains(missing.member().toString()).doesNotContain(delivered.member().toString());
        assertThat(document(familyDocs(missing), HEALTH).path("requested").asBoolean()).isTrue();
        assertThat(document(familyDocs(delivered), HEALTH).path("requested").asBoolean()).isFalse();

        // Up to date neither, and with nobody left to ask nothing is saved.
        assertThat(submit("POST", "/v1/kraal/change-requests/" + card + "/approve", irene, null).statusCode()).isEqualTo(200);
        UUID nobody = Ids.newId();
        HttpResponse<String> none = askFor(irene, nobody, HEALTH, members(delivered.member()));
        assertThat(none.statusCode()).as(none.body()).isEqualTo(200);
        assertThat(read(none).path("memberIds").size()).isZero();
        assertThat(values(read(none).path("settledMemberIds"))).containsExactly(delivered.member().toString());
        assertThat(asOwner(BREZO, "select count(*) from groups.document_request where id = '" + nobody + "'")).isEqualTo("0");
        assertThat(events(BREZO, nobody.toString())).isEmpty();

        // Rejected, or about to expire: it is needed again.
        UUID again = deliverHealthCard(missing);
        assertThat(option(irene, both, HEALTH).needed()).isEmpty();
        assertThat(submit("POST", "/v1/kraal/change-requests/" + again + "/reject", irene, "{\"familyMessage\":\"No se lee\"}")
                .statusCode()).isEqualTo(200);
        assertThat(option(irene, both, HEALTH).needed()).containsExactly(missing.member());
        ((AdjustableClock) clock).set(clock.instant().plus(Duration.ofDays(350)));
        assertThat(option(session("irene", BREZO), both, HEALTH).needed()).containsExactlyInAnyOrder(delivered.member(), missing.member());
        ((AdjustableClock) clock).reset();

        // Optional documents too, which nobody has yet; a signed text is settled.
        assertThat(option(pablo, both, IDENTITY).needed()).hasSize(2);
        signConsents(delivered);
        String marta = session("marta", BREZO);
        assertThat(option(marta, both, RULES)).isEqualTo(new Option(Set.of(missing.member()), Set.of(delivered.member())));
    }

    @Test
    void what_can_be_asked_depends_on_the_position_and_on_who_is_named() throws Exception {
        Family f = family(ALL_RIGHTS);
        String one = members(f.member());
        String url = "/v1/kraal/document-requests/options";
        String body = "{\"memberIds\":" + one + "}";
        // Each one, what they review: Irene the health card, Pablo the identity document. A scouter, nothing.
        assertThat(options(session("irene", BREZO), one)).contains(HEALTH.toString()).doesNotContain(IDENTITY.toString());
        assertThat(options(session("pablo", BREZO), one)).contains(IDENTITY.toString()).doesNotContain(HEALTH.toString());
        assertThat(options(session("raul", BREZO), one)).isEmpty();
        problem(submit("POST", url, session("elena", BREZO), body), 404, "not-found");
        problem(submit("POST", url, null, body), 401, "unauthenticated");
        problem(submit("POST", url, Tokens.of(SeedData.subject("ana"), sid()), body), 403, "second-factor-required");
        // Leak: with somebody of another group in the list, nothing.
        String tomas = session("tomas", DRAGO);
        problem(submit("POST", url, tomas, body), 404, "not-found");
        problem(submit("POST", url, tomas, "{\"memberIds\":" + members(f.member(), SeedData.person("drago", "noa")) + "}"), 404, "not-found");
        String pablo = session("pablo", BREZO);
        for (String wrong : List.of("{}", "{\"memberIds\":[]}", "{\"memberIds\":[null]}",
                "{\"memberIds\":" + members(f.member(), f.member()) + "}")) {
            problem(submit("POST", url, pablo, wrong), 400, "invalid-request");
        }
    }

    record Option(Set<UUID> needed, Set<UUID> settled) {
    }

    static String members(UUID... ids) {
        return Stream.of(ids).map(i -> "\"" + i + "\"").collect(Collectors.joining(",", "[", "]"));
    }

    HttpResponse<String> askFor(String token, UUID id, UUID type, String members) throws Exception {
        return submit("POST", "/v1/kraal/document-requests", token,
                "{\"id\":\"" + id + "\",\"documentTypeId\":\"" + type + "\",\"memberIds\":" + members + "}");
    }

    List<String> options(String token, String members) throws Exception {
        HttpResponse<String> r = submit("POST", "/v1/kraal/document-requests/options", token, "{\"memberIds\":" + members + "}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return values(read(r).path("options"), "documentTypeId");
    }

    Option option(String token, String members, UUID type) throws Exception {
        HttpResponse<String> r = submit("POST", "/v1/kraal/document-requests/options", token, "{\"memberIds\":" + members + "}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        for (JsonNode o : read(r).path("options")) {
            if (o.path("documentTypeId").asString().equals(type.toString())) {
                return new Option(ids(o.path("memberIds")), ids(o.path("settledMemberIds")));
            }
        }
        throw new AssertionError("Cannot be asked: " + type + " in " + r.body());
    }

    static Set<UUID> ids(JsonNode list) {
        return values(list).stream().map(UUID::fromString).collect(Collectors.toSet());
    }

    @Test
    void uploads_never_sent_are_deleted_after_24_hours() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID file = upload(f, HEALTH, jpeg(), "image/jpeg", "olvidada.jpg");
        assertThat(stored("uploads/" + file)).isNotNull();
        documentFiles.purgeUnsent();
        assertThat(asOwner(BREZO, "select status from groups.document_file where id = '" + file + "'")).isEqualTo("pending");
        ((AdjustableClock) clock).set(clock.instant().plus(Duration.ofHours(25)));
        assertThat(documentFiles.purgeUnsent()).isGreaterThanOrEqualTo(1);
        assertThat(asOwner(BREZO, "select status from groups.document_file where id = '" + file + "'")).isEqualTo("deleted");
        assertThat(stored("uploads/" + file)).isNull();
        ((AdjustableClock) clock).reset();
        problem(deliver(f, HEALTH, Ids.newId(), List.of(file), today().plusYears(1)), 409, "file-not-available");
    }

    // --- Leaks between groups, permissions and no session ---------------------------------------------------

    @Test
    void nothing_crosses_groups_for_the_kraal_or_the_family() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID request = deliverHealthCard(f);
        String irene = session("irene", BREZO);
        UUID file = UUID.fromString(read(get("/v1/kraal/change-requests/" + request, irene)).path("request").path("submitted")
                .path("files").get(0).path("id").asString());
        String brezoLink = read(get("/v1/kraal/files/" + file + "/link", irene)).path("url").asString();

        String tomas = session("tomas", DRAGO);
        assertThat(read(get("/v1/kraal/change-requests", tomas)).path("changeRequests").toString()).doesNotContain(request.toString());
        problem(get("/v1/kraal/change-requests/" + request, tomas), 404, "not-found");
        problem(submit("POST", "/v1/kraal/change-requests/" + request + "/approve", tomas, null), 404, "not-found");
        problem(submit("POST", "/v1/kraal/change-requests/" + request + "/reject", tomas, "{\"familyMessage\":\"x\"}"), 404, "not-found");
        problem(get("/v1/kraal/files/" + file + "/link", tomas), 404, "not-found");
        problem(get("/v1/kraal/members/" + f.member() + "/documents", tomas), 404, "not-found");
        problem(submit("PATCH", "/v1/kraal/document-types/" + HEALTH, tomas, "{\"name\":\"x\"}"), 404, "not-found");
        assertThat(read(get("/v1/kraal/document-types", tomas)).path("types").toString())
                .doesNotContain(HEALTH.toString()).contains(HEALTH_DRAGO.toString());
        problem(submit("POST", "/v1/kraal/document-requests", tomas, "{\"id\":\"" + Ids.newId() + "\",\"documentTypeId\":\""
                + HEALTH_DRAGO + "\",\"memberIds\":[\"" + f.member() + "\"]}"), 404, "not-found");
        problem(submit("POST", "/v1/kraal/document-requests", tomas, "{\"id\":\"" + Ids.newId() + "\",\"documentTypeId\":\""
                + HEALTH + "\",\"memberIds\":[\"" + SeedData.person("drago", "noa") + "\"]}"), 404, "not-found");
        // The roster of Drago knows nothing of Brezo's pending documents.
        assertThat(read(get("/v1/kraal/members?documents=pending", tomas)).toString()).doesNotContain(f.member().toString());

        // Iván, a Drago family, in his group.
        String ivan = familySession("ivan", DRAGO);
        problem(app("GET", "/v1/family/children/" + f.member() + "/documents", ivan, null), 404, "not-found");
        problem(app("GET", "/v1/family/files/" + file + "/link", ivan, null), 404, "not-found");
        problem(app("POST", "/v1/family/change-requests/" + request + "/withdraw", ivan, null), 404, "not-found");
        problem(app("POST", "/v1/family/files", ivan, "{\"id\":\"" + Ids.newId() + "\",\"memberId\":\"" + f.member()
                + "\",\"documentTypeId\":\"" + HEALTH + "\",\"mimeType\":\"image/jpeg\",\"size\":10,\"name\":\"x.jpg\"}"), 404, "not-found");
        // The same request id from Drago is a conflict, never a hint of the other group's row.
        HttpResponse<String> clash = app("POST", "/v1/family/change-requests", ivan, "{\"id\":\"" + request + "\",\"memberId\":\""
                + SeedData.person("drago", "aday") + "\",\"documentTypeId\":\"" + HEALTH_DRAGO + "\",\"fileIds\":[\"" + Ids.newId() + "\"],"
                + "\"expiresOn\":\"" + today().plusYears(1) + "\"}");
        assertThat(clash.statusCode()).as(clash.body()).isIn(404, 409);
        assertThat(clash.body()).doesNotContain(f.member().toString());
        // In storage, the key under Drago's prefix does not exist.
        assertThat(CurrentContext.with(Context.system(DRAGO), () -> files.exists("documents/" + file))).isFalse();
        // A Brezo link still opens only what it was issued for.
        assertThat(open(brezoLink).statusCode()).isEqualTo(200);
        assertThat(asOwner(DRAGO, "select count(*) from groups.change_request where id = '" + request + "'")).isEqualTo("0");
    }

    @Test
    void without_a_session_every_operation_is_refused() throws Exception {
        UUID x = Ids.newId();
        List<HttpResponse<String>> calls = new ArrayList<>();
        calls.add(app("GET", "/v1/family/children/" + x + "/documents", null, null));
        calls.add(app("GET", "/v1/family/children/" + x + "/documents/" + HEALTH, null, null));
        calls.add(app("GET", "/v1/family/me/documents", null, null));
        calls.add(app("GET", "/v1/family/me/documents/" + HEALTH, null, null));
        calls.add(app("POST", "/v1/family/files", null, "{}"));
        calls.add(app("GET", "/v1/family/files/" + x + "/link", null, null));
        calls.add(app("POST", "/v1/family/change-requests", null, "{}"));
        calls.add(app("POST", "/v1/family/change-requests/" + x + "/withdraw", null, null));
        calls.add(get("/v1/kraal/document-types", null));
        calls.add(submit("POST", "/v1/kraal/document-types", null, "{}"));
        calls.add(submit("PATCH", "/v1/kraal/document-types/" + x, null, "{}"));
        calls.add(get("/v1/kraal/change-requests", null));
        calls.add(get("/v1/kraal/change-requests/" + x, null));
        calls.add(submit("POST", "/v1/kraal/change-requests/" + x + "/approve", null, null));
        calls.add(submit("POST", "/v1/kraal/change-requests/" + x + "/adjust", null, "{}"));
        calls.add(submit("POST", "/v1/kraal/change-requests/" + x + "/reject", null, "{}"));
        calls.add(submit("POST", "/v1/kraal/document-requests", null, "{}"));
        calls.add(submit("POST", "/v1/kraal/document-requests/options", null, "{}"));
        calls.add(get("/v1/kraal/members/" + x + "/documents", null));
        calls.add(get("/v1/kraal/files/" + x + "/link", null));
        for (HttpResponse<String> r : calls) {
            problem(r, 401, "unauthenticated");
        }
        // Opening a file needs no session, but a valid link.
        problem(get("/v1/files/content?token=nonsense", null), 403, "link-expired");
    }

    @Test
    void the_kraal_operations_need_their_position() throws Exception {
        Family f = family(ALL_RIGHTS);
        UUID request = deliverHealthCard(f);
        // Elena (treasurer) and Raúl (scouter) review nothing; Raúl sees the member's block, Elena not even that.
        String elena = session("elena", BREZO);
        problem(get("/v1/kraal/change-requests", elena), 403, "forbidden");
        problem(get("/v1/kraal/change-requests/" + request, elena), 404, "not-found");
        problem(get("/v1/kraal/members/" + f.member() + "/documents", elena), 404, "not-found");
        problem(get("/v1/kraal/document-types", elena), 403, "forbidden");
        problem(submit("PATCH", "/v1/kraal/document-types/" + HEALTH, elena, "{\"name\":\"x\"}"), 403, "forbidden");
        String raul = session("raul", BREZO);
        problem(get("/v1/kraal/change-requests", raul), 403, "forbidden");
        assertThat(get("/v1/kraal/members/" + f.member() + "/documents", raul).statusCode()).isEqualTo(200);
        // The group coordination reviews everything.
        String marta = session("marta", BREZO);
        assertThat(values(read(get("/v1/kraal/change-requests", marta)).path("changeRequests"), "id")).contains(request.toString());
    }

    // --- small helpers ---

    interface Call {
        HttpResponse<String> run() throws Exception;
    }

    static HttpResponse<String> call(Call c) {
        try {
            return c.run();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    static List<String> values(JsonNode list) {
        List<String> r = new ArrayList<>();
        list.forEach(n -> r.add(n.asString()));
        return r;
    }

    static List<String> values(JsonNode list, String field) {
        List<String> r = new ArrayList<>();
        list.forEach(n -> r.add(n.path(field).asString()));
        return r;
    }
}
