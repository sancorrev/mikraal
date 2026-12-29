package app.mikraal.app.testing;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** What has arrived at an address of the Mailpit of {@link LocalKeycloak}, the newest first. */
public final class Mailbox {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final HttpClient HTTP = HttpClient.newHttpClient();
    private static final Pattern LINK = Pattern.compile("https?://\\S+");

    public record Email(String subject, String text, String html) {

        public String link() {
            Matcher m = LINK.matcher(text);
            if (!m.find()) {
                throw new AssertionError("No link in «" + subject + "»");
            }
            return m.group();
        }
    }

    private Mailbox() {
    }

    public static List<Email> of(String address) throws Exception {
        List<Email> r = new ArrayList<>();
        for (JsonNode m : get("/api/v1/search?limit=50&query=" + URLEncoder.encode("to:\"" + address + "\"", StandardCharsets.UTF_8)).path("messages")) {
            JsonNode whole = get("/api/v1/message/" + m.path("ID").asString());
            r.add(new Email(whole.path("Subject").asString(), whole.path("Text").asString(), whole.path("HTML").asString()));
        }
        return r;
    }

    /** Waits until there are that many, since they are sent after answering. */
    public static List<Email> waitFor(String address, int howMany) throws Exception {
        for (int i = 0; i < 100; i++) {
            List<Email> found = of(address);
            if (found.size() >= howMany) {
                return found;
            }
            Thread.sleep(100);
        }
        throw new AssertionError("Fewer than " + howMany + " emails");
    }

    private static JsonNode get(String path) throws Exception {
        return JSON.readTree(HTTP.send(HttpRequest.newBuilder(URI.create(LocalKeycloak.mailbox() + path)).build(),
                HttpResponse.BodyHandlers.ofString()).body());
    }
}
