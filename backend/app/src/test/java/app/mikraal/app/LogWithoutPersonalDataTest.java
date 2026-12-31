package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.SeedData;
import app.mikraal.app.testing.SyntheticGroups;
import app.mikraal.app.testing.IntegrationTest;
import app.mikraal.app.testing.Tokens;
import app.mikraal.platform.clock.AdjustableClock;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.context.TestPropertySource;

/**
 * No personal data in the log: everything the backend writes at startup (migrations and
 * seed included) and while serving requests, failing ones too, is captured and every seed value is searched for.
 */
@ExtendWith(OutputCaptureExtension.class)
@TestPropertySource(properties = "mikraal.test.own-context=log")
/* Last: it goes through everything and changes seeded records on its way. */
@org.junit.jupiter.api.Order(Integer.MAX_VALUE)
class LogWithoutPersonalDataTest extends IntegrationTest {

    @org.springframework.beans.factory.annotation.Autowired
    app.mikraal.app.testing.TestSetup.TestPendingProvider pendingTest;
    @org.springframework.beans.factory.annotation.Autowired
    app.mikraal.access.api.Permissions permissions;
    @org.springframework.beans.factory.annotation.Autowired
    app.mikraal.groups.api.DataExports exports;
    @org.springframework.beans.factory.annotation.Autowired
    app.mikraal.app.testing.TestSetup.TestEraser eraser;
    @org.springframework.beans.factory.annotation.Autowired
    app.mikraal.groups.api.RoundTurnover turnover;
    @org.springframework.beans.factory.annotation.Autowired
    java.time.Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    app.mikraal.app.testing.TestSetup.TestReviewQueue queueTest;
    @org.springframework.beans.factory.annotation.Autowired
    app.mikraal.app.testing.TestSetup.RecordingPush push;
    @org.springframework.beans.factory.annotation.Autowired
    app.mikraal.app.testing.TestSetup.RecordingEmail emailTest;
    @org.springframework.beans.factory.annotation.Autowired
    app.mikraal.activities.api.NotificationQueue notifications;
    @org.springframework.beans.factory.annotation.Autowired
    app.mikraal.platform.outbox.Dispatcher dispatcher;

    @Test
    void the_log_contains_no_personal_data(CapturedOutput output) throws Exception {
        String token = Tokens.of(SeedData.subject("ana"), sid());
        get("/v1/test/context", token);
        get("/v1/test/failure", token);
        get("/v1/family/does-not-exist", token);
        get("/v1/test/context", "fake-token");
        // Package 04: an application with made-up names goes through the family API and the kraal inbox.
        String subject = java.util.UUID.randomUUID().toString();
        String email = "log-" + subject.substring(0, 8) + "@example.com";
        String family = Tokens.with(subject, sid(), java.util.Map.of("email", email, "email_verified", true));
        submit("POST", "/v1/accounts", family, "{\"id\":\"" + app.mikraal.platform.id.Ids.newId()
                + "\",\"adult\":true,\"termsVersion\":\"DRAFT-2026-12\"}");
        java.util.UUID application = app.mikraal.platform.id.Ids.newId();
        String draft = "{\"id\":\"" + application + "\",\"groupId\":\"" + SeedData.group("brezo") + "\",\"forWhom\":\"child\","
                + "\"member\":{\"name\":\"Zuriñe\",\"surnames\":\"Logprueba Inventada\",\"birthDate\":\"2014-03-03\"},"
                + "\"guardians\":[{\"name\":\"Amaia\",\"surnames\":\"Logprueba Inventada\",\"isMe\":true}]}";
        familyApp("POST", "/v1/family/enrollments", family, draft);
        assertThat(familyApp("POST", "/v1/family/enrollments/" + application + "/submit", family, null).statusCode()).isEqualTo(200);
        assertThat(familyApp("POST", "/v1/family/enrollments", family, draft.replace("2014-03-03", "not-a-date")).statusCode()).isEqualTo(400);
        String marta = Tokens.withSecondFactor(SeedData.subject("marta"), sid());
        submit("PUT", "/v1/session/context", marta, "{\"groupId\":\"" + SeedData.group("brezo") + "\"}");
        get("/v1/kraal/enrollments", marta);
        assertThat(submit("POST", "/v1/kraal/enrollments/" + application + "/reject", marta,
                "{\"familyMessage\":\"Mensaje Logprueba\",\"internalNote\":\"Nota Logprueba\"}").statusCode()).isEqualTo(200);

        // Package 05: Sofía (holder of her record) delivers a document whose file name carries made-up personal data,
        // the secretary opens and rejects it with a reason. Neither the name, the reason nor the links reach the log.
        String sofia = Tokens.of(SeedData.subject("sofia"), sid());
        submit("PUT", "/v1/session/context", sofia, "{\"groupId\":\"" + SeedData.group("brezo") + "\"}");
        java.util.UUID identity = SeedData.groupNode("brezo").list("document_types").get(1).id("id");
        java.util.UUID file = app.mikraal.platform.id.Ids.newId();
        byte[] pdf = "%PDF-1.4\n%Logprueba\n%%EOF\n".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        java.net.http.HttpResponse<String> upload = familyApp("POST", "/v1/family/files", sofia, "{\"id\":\"" + file
                + "\",\"memberId\":\"" + SeedData.person("brezo", "sofia") + "\",\"documentTypeId\":\"" + identity
                + "\",\"mimeType\":\"application/pdf\",\"size\":" + pdf.length + ",\"name\":\"DNI Logprueba Ainhoa.pdf\"}");
        assertThat(upload.statusCode()).as(upload.body()).isEqualTo(200);
        String uploadUrl = tools.jackson.databind.json.JsonMapper.builder().build().readTree(upload.body()).path("uploadUrl").asString();
        http.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(uploadUrl)).header("Content-Type", "application/pdf")
                .PUT(java.net.http.HttpRequest.BodyPublishers.ofByteArray(pdf)).build(), java.net.http.HttpResponse.BodyHandlers.ofString());
        java.util.UUID request = app.mikraal.platform.id.Ids.newId();
        assertThat(familyApp("POST", "/v1/family/change-requests", sofia, "{\"id\":\"" + request + "\",\"memberId\":\""
                + SeedData.person("brezo", "sofia") + "\",\"documentTypeId\":\"" + identity + "\",\"fileIds\":[\"" + file + "\"]}")
                .statusCode()).isEqualTo(200);
        String pablo = Tokens.withSecondFactor(SeedData.subject("pablo"), sid());
        submit("PUT", "/v1/session/context", pablo, "{\"groupId\":\"" + SeedData.group("brezo") + "\"}");
        String link = tools.jackson.databind.json.JsonMapper.builder().build()
                .readTree(get("/v1/kraal/files/" + file + "/link", pablo).body()).path("url").asString();
        assertThat(http.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(link)).GET().build(),
                java.net.http.HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(200);
        get("/v1/files/content?token=" + link.substring(link.indexOf("token=") + 6) + "x", null);
        assertThat(submit("POST", "/v1/kraal/change-requests/" + request + "/reject", pablo,
                "{\"familyMessage\":\"Rechazo Logprueba\"}").statusCode()).isEqualTo(200);

        // Package 06: Ana reads and signs Mario's group rules, fails once with a wrong fingerprint and downloads the copy
        // (which carries his and her names). Neither the names nor the text reach the log.
        String ana = Tokens.of(SeedData.subject("ana"), sid());
        submit("PUT", "/v1/session/context", ana, "{\"groupId\":\"" + SeedData.group("brezo") + "\"}");
        java.util.UUID rules = SeedData.groupNode("brezo").list("document_types").get(3).id("id");
        java.util.UUID mario = SeedData.person("brezo", "mario");
        java.net.http.HttpResponse<String> text = familyApp("GET", "/v1/family/documents/" + rules + "/text?memberId=" + mario, ana, null);
        assertThat(text.statusCode()).as(text.body()).isEqualTo(200);
        tools.jackson.databind.JsonNode t = tools.jackson.databind.json.JsonMapper.builder().build().readTree(text.body());
        String signature = app.mikraal.platform.id.Ids.newId().toString();
        String body = "{\"versionId\":\"" + t.path("versionId").asString() + "\",\"language\":\"es-ES\",\"wording\":\"guardian\","
                + "\"sha256\":\"%s\",\"items\":[{\"id\":\"" + signature + "\",\"memberId\":\"" + mario + "\"}]}";
        assertThat(familyApp("POST", "/v1/family/signatures", ana, body.formatted("0".repeat(64))).statusCode()).isEqualTo(400);
        assertThat(familyApp("POST", "/v1/family/signatures", ana, body.formatted(t.path("sha256").asString())).statusCode()).isEqualTo(200);
        assertThat(familyApp("GET", "/v1/family/signatures/" + signature + "/copy", ana, null).statusCode()).isEqualTo(200);

        // Package 07: Ana sends Lucía's health record with made-up data, fails once with an invalid content, Irene opens it
        // and adjusts it with a message, the secretary is refused, and Ana reads who opened it. No health data in the log.
        tools.jackson.databind.json.JsonMapper mapper = tools.jackson.databind.json.JsonMapper.builder().build();
        java.util.UUID lucia = SeedData.person("brezo", "lucia");
        tools.jackson.databind.JsonNode health = mapper.readTree(familyApp("GET", "/v1/family/children/" + lucia + "/health", ana, null).body());
        tools.jackson.databind.JsonNode d = health.path("declaration");
        String declaration = "{\"version\":\"" + d.path("version").asString() + "\",\"language\":\"es-ES\",\"wording\":\"guardian\","
                + "\"sha256\":\"" + d.path("sha256").asString() + "\"}";
        String record = "{\"allergies\":{\"answer\":\"%s\",\"items\":[{\"what\":\"Saludprueba alergia inventada\"}]},"
                + "\"medication\":{\"answer\":\"yes\",\"items\":[{\"name\":\"Saludprueba jarabe\",\"dose\":\"Saludprueba dosis\","
                + "\"carriesIt\":true}]},\"diet\":{\"answer\":\"yes\",\"details\":\"Saludprueba dieta\"},\"conditions\":"
                + "{\"answer\":\"unanswered\"},\"observations\":{\"answer\":\"no\"},\"emergencyContacts\":[{\"name\":"
                + "\"Saludprueba contacto\",\"phone\":\"600111222\"}]}";
        assertThat(familyApp("POST", "/v1/family/children/" + lucia + "/health/change-requests", ana, "{\"id\":\""
                + app.mikraal.platform.id.Ids.newId() + "\",\"content\":" + record.formatted("no") + ",\"declaration\":"
                + declaration + "}").statusCode()).isEqualTo(400);
        java.util.UUID healthChange = app.mikraal.platform.id.Ids.newId();
        assertThat(familyApp("POST", "/v1/family/children/" + lucia + "/health/change-requests", ana, "{\"id\":\"" + healthChange
                + "\",\"content\":" + record.formatted("yes") + ",\"declaration\":" + declaration + "}").statusCode()).isEqualTo(200);
        String irene = Tokens.withSecondFactor(SeedData.subject("irene"), sid());
        submit("PUT", "/v1/session/context", irene, "{\"groupId\":\"" + SeedData.group("brezo") + "\"}");
        assertThat(get("/v1/kraal/health-change-requests/" + healthChange, irene).statusCode()).isEqualTo(200);
        assertThat(submit("POST", "/v1/kraal/health-change-requests/" + healthChange + "/adjust", irene, "{\"content\":"
                + record.formatted("yes").replace("Saludprueba dosis", "Saludprueba dosis corregida")
                + ",\"familyMessage\":\"Saludprueba mensaje\"}").statusCode()).isEqualTo(200);
        assertThat(get("/v1/kraal/members/" + lucia + "/health", irene).statusCode()).isEqualTo(200);
        assertThat(get("/v1/kraal/members/" + lucia + "/health", pablo).statusCode()).isEqualTo(403);
        assertThat(familyApp("GET", "/v1/family/children/" + lucia + "/health/accesses", ana, null).statusCode()).isEqualTo(200);

        // Package 08: Ana asks to change Lucía's address and phone, fails once with an invalid value, the secretary opens
        // it and rejects both fields with a reason (the seed stays as it was). No values in the log.
        String dataChange = "{\"id\":\"%s\",\"fields\":[\"address\",\"phone\"],\"before\":{},\"value\":{\"address\":"
                + "{\"line\":\"Calle Datosprueba 5\",\"postalCode\":\"%s\",\"municipality\":\"Datosprueba pueblo\"},"
                + "\"phone\":\"600 987 654\"}}";
        assertThat(familyApp("POST", "/v1/family/children/" + lucia + "/data-change-requests", ana,
                dataChange.formatted(app.mikraal.platform.id.Ids.newId(), "288")).statusCode()).isEqualTo(400);
        java.util.UUID dataRequest = app.mikraal.platform.id.Ids.newId();
        assertThat(familyApp("POST", "/v1/family/children/" + lucia + "/data-change-requests", ana,
                dataChange.formatted(dataRequest, "28801")).statusCode()).isEqualTo(200);
        assertThat(get("/v1/kraal/data-change-requests/" + dataRequest, pablo).statusCode()).isEqualTo(200);
        assertThat(submit("POST", "/v1/kraal/data-change-requests/" + dataRequest + "/resolve", pablo, "{\"decisions\":["
                + "{\"field\":\"address\",\"decision\":\"reject\",\"reason\":\"Datosprueba motivo\"},"
                + "{\"field\":\"phone\",\"decision\":\"reject\",\"reason\":\"Datosprueba motivo\"}]}").statusCode())
                .isEqualTo(200);

        // Package 09: Ana's home, once whole and once with a provider failing with personal data in its message.
        assertThat(familyApp("GET", "/v1/family/home", ana, null).statusCode()).isEqualTo(200);
        pendingTest.fail = true;
        try {
            java.net.http.HttpResponse<String> partial = familyApp("GET", "/v1/family/home", ana, null);
            assertThat(partial.statusCode()).isEqualTo(200);
            assertThat(partial.body()).doesNotContain("forced failure");
        } finally {
            pendingTest.reset();
        }

        // Package 08, second part: the secretary opens a period with a message, fails once, Ana answers for Lucía after
        // opening her health record and the secretary reminds the rest (an email per account). Neither the message nor
        // the recipients in the log.
        String deadline = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Madrid")).plusDays(3).toString();
        java.util.UUID period = app.mikraal.platform.id.Ids.newId();
        assertThat(submit("POST", "/v1/kraal/update-periods", pablo, "{\"id\":\"" + period + "\",\"sectionIds\":[],"
                + "\"deadline\":\"2020-01-01\",\"message\":\"Periodoprueba mensaje\"}").statusCode()).isEqualTo(400);
        assertThat(submit("POST", "/v1/kraal/update-periods", pablo, "{\"id\":\"" + period + "\",\"sectionIds\":[],"
                + "\"deadline\":\"" + deadline + "\",\"message\":\"Periodoprueba mensaje\"}").statusCode()).isEqualTo(200);
        assertThat(familyApp("GET", "/v1/family/children/" + lucia + "/health", ana, null).statusCode()).isEqualTo(200);
        assertThat(familyApp("POST", "/v1/family/update-periods/" + period + "/confirm", ana, "{\"id\":\""
                + app.mikraal.platform.id.Ids.newId() + "\",\"confirmations\":[{\"memberId\":\"" + lucia + "\",\"blocks\":"
                + "{\"data\":\"unchanged\",\"guardians\":\"unchanged\",\"documents\":\"unchanged\",\"health\":\"changed\"}}]}")
                .statusCode()).isEqualTo(200);
        assertThat(submit("POST", "/v1/kraal/update-periods/" + period + "/remind", pablo, "{}").statusCode()).isEqualTo(200);
        assertThat(get("/v1/kraal/update-periods/" + period + "/tracking", pablo).statusCode()).isEqualTo(200);

        // Package 09, second part: Ana's home with the period open (data to confirm for Mario's period of the seed), and
        // the kraal summary of each position, once with an area failing with personal data in its message.
        assertThat(familyApp("GET", "/v1/family/home", ana, null).statusCode()).isEqualTo(200);
        for (String who : java.util.List.of(marta, pablo, irene)) {
            assertThat(get("/v1/kraal/summary", who).statusCode()).isEqualTo(200);
        }
        queueTest.fail = true;
        try {
            java.net.http.HttpResponse<String> partial = get("/v1/kraal/summary", marta);
            assertThat(partial.statusCode()).isEqualTo(200);
            assertThat(partial.body()).doesNotContain("forced failure");
        } finally {
            queueTest.reset();
        }

        // Package 10, first part: Marta plans a round (once with wrong fields), marks Hugo to stay, reads the preview with
        // the members' names, fails to open it (every cap is 0) and cancels it. Neither the round's name nor the members' names in the log.
        java.util.UUID round = app.mikraal.platform.id.Ids.newId();
        String deadlineRound = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Madrid")).plusDays(3).toString();
        assertThat(submit("POST", "/v1/kraal/rounds", marta, "{\"id\":\"" + round + "\",\"name\":\"Rondaprueba\","
                + "\"validFrom\":\"2033-09-01\",\"validTo\":\"2032-08-31\",\"renewalDeadline\":\"" + deadlineRound + "\"}")
                .statusCode()).isEqualTo(400);
        assertThat(submit("POST", "/v1/kraal/rounds", marta, "{\"id\":\"" + round + "\",\"name\":\"Rondaprueba\","
                + "\"validFrom\":\"2033-09-01\",\"validTo\":\"2034-08-31\",\"renewalDeadline\":\"" + deadlineRound + "\","
                + "\"sections\":[" + java.util.stream.Stream.of("squirrels", "beavers", "cubs", "troop", "ventures", "rovers")
                        .map(k -> "{\"sectionId\":\"" + SeedData.section("brezo", k) + "\",\"capacity\":0}")
                        .collect(java.util.stream.Collectors.joining(",")) + "]}")
                .statusCode()).isEqualTo(200);
        assertThat(submit("PUT", "/v1/kraal/rounds/" + round + "/members/" + SeedData.person("brezo", "hugo") + "/stay", marta,
                "{\"stays\":true}").statusCode()).isEqualTo(200);
        assertThat(get("/v1/kraal/rounds/" + round, marta).body()).contains("Hugo");
        // Every section with a cap of 0: the renewal does not open, and the round is cancelled.
        assertThat(submit("POST", "/v1/kraal/rounds/" + round + "/open-renewal", marta, "{}").statusCode()).isEqualTo(409);
        assertThat(submit("POST", "/v1/kraal/rounds/" + round + "/cancel", marta, null).statusCode()).isEqualTo(200);

        // Package 10, second part: in Drago (renewal open in the seed), Iván reads Noa's renewal, sends a wrong step and a
        // right one, fails to complete it, and Tomás reads the tracking with names. No name in the log.
        String ivan = app.mikraal.app.testing.Tokens.of(SeedData.subject("ivan"), sid());
        assertThat(submit("PUT", "/v1/session/context", ivan, "{\"groupId\":\"" + SeedData.group("drago") + "\"}").statusCode())
                .isEqualTo(200);
        java.util.UUID noa = SeedData.person("drago", "noa");
        assertThat(familyApp("GET", "/v1/family/renewal", ivan, null).body()).contains("Noa");
        assertThat(familyApp("PUT", "/v1/family/renewal/members/" + noa, ivan, "{\"version\":0,\"step\":\"documents\","
                + "\"answer\":\"Renovacionprueba\"}").statusCode()).isEqualTo(400);
        assertThat(familyApp("POST", "/v1/family/renewal/members/" + noa + "/complete", ivan, null).statusCode()).isEqualTo(409);
        String tomas = app.mikraal.app.testing.Tokens.withSecondFactor(SeedData.subject("tomas"), sid());
        assertThat(submit("PUT", "/v1/session/context", tomas, "{\"groupId\":\"" + SeedData.group("drago") + "\"}").statusCode())
                .isEqualTo(200);
        assertThat(get("/v1/kraal/rounds/019af232-b2c2-7b72-8d62-2b3c4d5e6fa2/tracking", tomas).body()).contains("Noa");

        // Package 10, third part: reminder, refused and accepted withdrawal and the turnover, on a made-up group.
        SyntheticGroups.Group g = SyntheticGroups.create(permissions, 1, 1, LocalDate.now(ZoneId.of("Europe/Madrid")).plusDays(10),
                ZoneId.of("Europe/Madrid")).get(0);
        try {
            String coordinator = app.mikraal.app.testing.Tokens.withSecondFactor(g.coordinator().subject(), sid());
            assertThat(submit("PUT", "/v1/session/context", coordinator, "{\"groupId\":\"" + g.id() + "\"}").statusCode()).isEqualTo(200);
            String base = "/v1/kraal/rounds/" + g.planned();
            assertThat(submit("POST", base + "/open-renewal", coordinator, "{}").statusCode()).isEqualTo(200);
            assertThat(submit("POST", base + "/remind", coordinator, "{}").statusCode()).isEqualTo(200);
            assertThat(submit("PUT", base + "/renewal-deadline", coordinator, "{\"renewalDeadline\":\"" + g.start() + "\"}")
                    .statusCode()).isEqualTo(400);
            String member = "/v1/kraal/members/" + g.families().get(0).moves() + "/withdrawal";
            assertThat(submit("POST", member, coordinator, "{\"id\":\"" + app.mikraal.platform.id.Ids.newId()
                    + "\",\"lastDay\":\"1999-01-01\"}").statusCode()).isEqualTo(400);
            assertThat(submit("POST", member, coordinator, "{\"id\":\"" + app.mikraal.platform.id.Ids.newId() + "\",\"lastDay\":\""
                    + g.start().minusDays(11) + "\"}").statusCode()).isEqualTo(200);
            assertThat(get(base + "/tracking", coordinator).body()).contains("Mayor 0");
            ((AdjustableClock) clock).set(g.start().plusDays(1).atStartOfDay(g.zone()).toInstant());
            assertThat(turnover.review().rounds()).isEqualTo(1);
        } finally {
            ((AdjustableClock) clock).reset();
            SyntheticGroups.remove(java.util.List.of(g));
        }

        // Package 11: Raúl sends a notice with a made-up health detail; Ana's phone and the email fail, and the failure's
        // message carries the endpoint and the address.
        app.mikraal.platform.testing.FakeBrowser browser = new app.mikraal.platform.testing.FakeBrowser();
        String endpoint = app.mikraal.platform.testing.FakeBrowser.SERVICE + "Logpushendpoint-" + sid();
        String anaPhone = Tokens.of(SeedData.subject("ana"), sid());
        assertThat(submit("PUT", "/v1/session/context", anaPhone, "{\"groupId\":\"" + SeedData.group("brezo") + "\"}").statusCode()).isEqualTo(200);
        assertThat(familyApp("PUT", "/v1/family/devices/" + app.mikraal.platform.id.Ids.newId(), anaPhone,
                app.mikraal.platform.testing.FakeBrowser.registration(endpoint, browser.p256dh(), browser.auth())).statusCode()).isEqualTo(204);
        push.failing.add(endpoint);
        emailTest.failing.add(SeedData.account("ana").text("email"));
        String raulKraal = Tokens.withSecondFactor(SeedData.subject("raul"), sid());
        assertThat(submit("PUT", "/v1/session/context", raulKraal, "{\"groupId\":\"" + SeedData.group("brezo") + "\"}").statusCode()).isEqualTo(200);
        java.util.UUID notice = app.mikraal.platform.id.Ids.newId();
        assertThat(submit("POST", "/v1/kraal/notices", raulKraal, "{\"id\":\"" + notice + "\",\"sectionId\":\""
                + SeedData.section("brezo", "troop") + "\",\"text\":\"Avisoprueba: traed el inhalador\"}").statusCode()).isEqualTo(200);
        notifications.deliver();
        // Second part: everything above told something on its own (the applicant, Ana's requests, the reminders). The next
        // day at noon it leaves, with Ana's phone, her address and the applicant's failing.
        emailTest.failing.add(email);
        while (dispatcher.dispatch() > 0) {
            // Until none is left.
        }
        ((AdjustableClock) clock).set(LocalDate.now(ZoneId.of("Europe/Madrid")).plusDays(1).atTime(12, 0)
                .atZone(ZoneId.of("Europe/Madrid")).toInstant());
        try {
            int sentBefore = emailTest.sent.size();
            notifications.deliver();
            assertThat(emailTest.sent.size()).isGreaterThan(sentBefore);
            assertThat(emailTest.sent.toString()).doesNotContain("Logprueba").doesNotContain("Saludprueba")
                    .doesNotContain("Datosprueba").doesNotContain("Periodoprueba").doesNotContain("Avisoprueba");
        } finally {
            ((AdjustableClock) clock).reset();
        }
        push.failing.clear();
        emailTest.failing.clear();
        assertThat(familyApp("GET", "/v1/family/notices/" + notice, anaPhone, null).body()).contains("Avisoprueba");
        // Third part: Marta publishes an announcement with an attachment and connects a mailbox, once with a wrong code; its
        // provider fails when sending. Ana reads and confirms it. Neither what was written, the attachment's name, the
        // address nor any credential in the log.
        java.util.UUID plan = app.mikraal.platform.id.Ids.newId();
        java.net.http.HttpResponse<String> planUpload = submit("POST", "/v1/kraal/announcement-files", marta, "{\"id\":\"" + plan
                + "\",\"mimeType\":\"application/pdf\",\"size\":" + pdf.length + ",\"name\":\"Tablonprueba plan.pdf\"}");
        assertThat(planUpload.statusCode()).as(planUpload.body()).isEqualTo(200);
        http.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(mapper.readTree(planUpload.body()).path("uploadUrl").asString()))
                .header("Content-Type", "application/pdf").PUT(java.net.http.HttpRequest.BodyPublishers.ofByteArray(pdf)).build(),
                java.net.http.HttpResponse.BodyHandlers.ofString());
        java.util.UUID announcement = app.mikraal.platform.id.Ids.newId();
        String writing = "{\"id\":\"" + announcement + "\",\"title\":\"Tablonprueba titular\",\"text\":\"Tablonprueba: traed el inhalador\","
                + "\"allSections\":true,\"date\":\"%s\",\"place\":\"Tablonprueba lugar\",\"requestConfirmation\":true,\"fileIds\":[\"" + plan + "\"]}";
        assertThat(submit("POST", "/v1/kraal/announcements", marta, writing.formatted("2020-01-01")).statusCode()).isEqualTo(400);
        assertThat(submit("POST", "/v1/kraal/announcements", marta, writing.formatted("2030-01-01")).statusCode()).isEqualTo(200);
        String mailState = "";
        for (String wrong : new String[] {"Codigoprueba-malo", null}) {
            java.net.URI consent = java.net.URI.create(mapper.readTree(submit("POST", "/v1/kraal/email-account/connect", marta,
                    "{\"provider\":\"google\"}").body()).path("authorizationUrl").asString());
            mailState = app.mikraal.platform.testing.FakeMailProviders.fields(consent.getRawQuery()).get("state");
            String code = wrong != null ? wrong
                    : MAIL.consent(consent, "tablonprueba@example.com", app.mikraal.platform.testing.FakeMailProviders.GOOGLE_SEND);
            assertThat(submit("POST", "/v1/kraal/email-account/complete", marta, "{\"state\":\"" + mailState + "\",\"code\":\"" + code
                    + "\"}").statusCode()).isEqualTo(wrong == null ? 200 : 409);
        }
        assertThat(submit("POST", "/v1/kraal/announcements/" + announcement + "/publish", marta, "{\"version\":1}").statusCode()).isEqualTo(200);
        MAIL.fail(500, "{\"error\":\"Tablonprueba for tablonprueba@example.com\"}", 1);
        ((AdjustableClock) clock).set(LocalDate.now(ZoneId.of("Europe/Madrid")).plusDays(2).atTime(12, 0)
                .atZone(ZoneId.of("Europe/Madrid")).toInstant());
        try {
            notifications.deliver();
            MAIL.removePermission("tablonprueba@example.com");
            ((AdjustableClock) clock).set(clock.instant().plus(java.time.Duration.ofHours(1)));
            notifications.deliver();
            assertThat(familyApp("GET", "/v1/family/announcements/" + announcement, anaPhone, null).body()).contains("Tablonprueba");
            assertThat(familyApp("POST", "/v1/family/announcements/" + announcement + "/confirm", anaPhone, "{\"version\":1}").statusCode())
                    .isEqualTo(200);
            String planLink = mapper.readTree(familyApp("GET", "/v1/family/announcements/" + announcement + "/attachments/" + plan + "/link",
                    anaPhone, null).body()).path("url").asString();
            assertThat(http.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(planLink)).GET().build(),
                    java.net.http.HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(200);
            assertThat(submit("POST", "/v1/kraal/announcements/" + announcement + "/withdraw", marta, null).statusCode()).isEqualTo(200);
        } finally {
            ((AdjustableClock) clock).reset();
            MAIL.reset();
            submit("DELETE", "/v1/kraal/email-account", marta, null);
        }
        assertThat(emailTest.sent.toString() + push.sent).doesNotContain("Tablonprueba").doesNotContain("inhalador");

        // Package 12, first part: Marta prepares an activity, once with a day that has passed, and publishes it; Ana reads its
        // authorization, with Lucía's name, and opens her calendar with the link. Neither what was written nor the link's token.
        java.util.UUID activity = app.mikraal.platform.id.Ids.newId();
        String plans = "{\"id\":\"" + activity + "\",\"type\":\"outing\",\"title\":\"Salidaprueba\",\"description\":\"Salidaprueba: traed el inhalador\","
                + "\"allSections\":true,\"dates\":{\"startDate\":\"%s\",\"endDate\":\"%s\"},\"place\":\"Salidaprueba lugar\",\"signUp\":"
                + "{\"authorizationDetails\":\"Salidaprueba detalle\"}}";
        assertThat(submit("POST", "/v1/kraal/activities", marta, plans.formatted("2020-01-01", "2020-01-01")).statusCode()).isEqualTo(400);
        String soon = LocalDate.now(ZoneId.of("Europe/Madrid")).plusDays(20).toString();
        assertThat(submit("POST", "/v1/kraal/activities", marta, plans.formatted(soon, soon)).statusCode()).isEqualTo(200);
        assertThat(submit("POST", "/v1/kraal/activities/" + activity + "/publish", marta, "{\"version\":1}").statusCode()).isEqualTo(200);
        String authorization = familyApp("GET", "/v1/family/activities/" + activity + "/authorization?memberId=" + lucia, anaPhone, null).body();
        assertThat(authorization).contains("Salidaprueba detalle");
        // Second part: Ana signs Lucía up, first with another fingerprint, and Marta sees who goes.
        tools.jackson.databind.JsonNode toSign = mapper.readTree(authorization);
        String signUp = "{\"versionId\":\"" + toSign.path("versionId").asString() + "\",\"language\":\"" + toSign.path("language").asString()
                + "\",\"wording\":\"" + toSign.path("wording").asString() + "\",\"sha256\":\"%s\",\"items\":[{\"id\":\""
                + app.mikraal.platform.id.Ids.newId() + "\",\"memberId\":\"" + lucia + "\"}]}";
        assertThat(familyApp("POST", "/v1/family/activities/" + activity + "/signups", anaPhone, signUp.formatted("0".repeat(64))).statusCode())
                .isEqualTo(400);
        assertThat(familyApp("POST", "/v1/family/activities/" + activity + "/signups", anaPhone,
                signUp.formatted(toSign.path("sha256").asString())).statusCode()).isEqualTo(200);
        assertThat(get("/v1/kraal/activities/" + activity + "/signups", marta).body()).contains("Lucía");
        String calendarUrl = mapper.readTree(familyApp("POST", "/v1/family/calendar-link", anaPhone, null).body()).path("url").asString();
        String calendarToken = calendarUrl.substring(calendarUrl.lastIndexOf('/') + 1).replace(".ics", "");
        assertThat(get("/v1/calendars/" + calendarToken + ".ics", null).body()).contains("Salidaprueba");
        assertThat(submit("POST", "/v1/kraal/activities/" + activity + "/cancel", marta, null).statusCode()).isEqualTo(200);
        assertThat(familyApp("DELETE", "/v1/family/calendar-link", anaPhone, null).statusCode()).isEqualTo(204);
        assertThat(get("/v1/calendars/" + calendarToken + ".ics", null).statusCode()).isEqualTo(404);

        // Package 14: a copy of the data, a request answered with a reason and an account that is deleted, with a failure halfway.
        java.util.UUID copy = app.mikraal.platform.id.Ids.newId();
        assertThat(familyApp("POST", "/v1/family/data-exports", anaPhone, "{\"id\":\"" + copy + "\"}").statusCode()).isEqualTo(202);
        assertThat(exports.work()).isPositive();
        assertThat(familyApp("GET", "/v1/family/data-exports/" + copy + "/content", anaPhone, null).statusCode()).isEqualTo(200);
        java.util.UUID asked = app.mikraal.platform.id.Ids.newId();
        assertThat(familyApp("POST", "/v1/family/rights-requests", anaPhone, "{\"id\":\"" + asked + "\",\"memberId\":\"" + SeedData.person("brezo", "lucia")
                + "\",\"kind\":\"erasure\"}").statusCode()).isEqualTo(200);
        assertThat(submit("POST", "/v1/kraal/rights-requests/" + asked + "/reject", marta, "{\"reason\":\"Derechosprueba\"}").statusCode()).isEqualTo(200);
        eraser.fail = true;
        String leaving = Tokens.with(subject, sid(), java.util.Map.of("email", email, "email_verified", true, "auth_time", clock.instant().getEpochSecond()));
        assertThat(submit("POST", "/v1/accounts/me/deletion", leaving, null).statusCode()).isEqualTo(204);
        eraser.fail = false;

        String log = output.getAll();
        assertThat(log).contains("stopped halfway").doesNotContain("Derechosprueba").doesNotContain(subject);
        assertThat(log).doesNotContain("Salidaprueba").doesNotContain(calendarToken).doesNotContain(toSign.path("sha256").asString());
        assertThat(log).contains("The provider no longer accepts the mailbox of a group");
        assertThat(log).doesNotContainIgnoringCase("tablonprueba").doesNotContain("Codigoprueba").doesNotContain(mailState);
        MAIL.secrets.forEach(x -> assertThat(log).doesNotContain(x));
        assertThat(log).contains("Notification retry channel=push").contains("Notification retry channel=email")
                .doesNotContain("Avisoprueba").doesNotContain("inhalador").doesNotContain("Logpushendpoint")
                .doesNotContain(browser.p256dh()).doesNotContain(browser.auth());
        assertThat(log).doesNotContain("Mayor 0").doesNotContain("Inventado").doesNotContain(g.name())
                .doesNotContain(g.families().get(0).mother().email());
        assertThat(log).doesNotContain("Renovacionprueba").doesNotContain("Noa").doesNotContain("Hernández Afonso");
        assertThat(log).doesNotContain("Rondaprueba").doesNotContain("Vidal Roca");
        assertThat(log).doesNotContain("Periodoprueba").doesNotContain("javier.herrero@example.com")
                .doesNotContain("carmen.vidal@example.com");
        assertThat(log).contains("Pending provider test failed: IllegalStateException");
        assertThat(log).contains("Review queue test failed: IllegalStateException").doesNotContain("forced failure");
        assertThat(log).doesNotContain("Datosprueba").doesNotContain("600 987 654");
        assertThat(log).doesNotContain("Saludprueba").doesNotContain("600111222")
                .doesNotContain(d.path("text").asString().lines().skip(2).findFirst().orElseThrow());
        assertThat(log).contains("Seed loaded").contains("Internal error id=");
        for (String data : SeedData.personalData()) {
            assertThat(log).as("The log contains «%s»", data).doesNotContain(data);
        }
        assertThat(log).doesNotContain("Bearer ").doesNotContain(token);
        assertThat(log).doesNotContain("Ainhoa").doesNotContain(link.substring(link.indexOf("token=") + 6))
                .doesNotContain(uploadUrl.substring(uploadUrl.indexOf('?') + 1));
        assertThat(log).doesNotContain(t.path("text").asString().lines().skip(2).findFirst().orElseThrow())
                .doesNotContain(t.path("sha256").asString());
        assertThat(log).doesNotContain("Zuriñe").doesNotContain("Logprueba").doesNotContain("Amaia").doesNotContain(email);
    }

    private java.net.http.HttpResponse<String> familyApp(String method, String path, String token, String json) throws Exception {
        java.net.http.HttpRequest.Builder b = java.net.http.HttpRequest.newBuilder(java.net.URI.create("http://localhost:" + port + path))
                .method(method, json == null ? java.net.http.HttpRequest.BodyPublishers.noBody() : java.net.http.HttpRequest.BodyPublishers.ofString(json))
                .header("Content-Type", "application/json").header("Mikraal-App", "1.0.0").header("Authorization", "Bearer " + token);
        return http.send(b.build(), java.net.http.HttpResponse.BodyHandlers.ofString());
    }
}
