package app.mikraal.platform.push;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.UnaryOperator;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 11. Web Push (RFC 8030), encrypted for the browser (RFC 8291) and signed with VAPID (RFC 8292). Tested against
 * a simulated push service only, never against the real ones of Google, Mozilla, Apple or Microsoft (S182).
 */
public class WebPushChannel implements PushChannel {

    /** A push that waited longer than this for a phone that is off is no longer news; the email is there. */
    private static final Duration TTL = Duration.ofDays(1);
    private static final Duration TIMEOUT = Duration.ofSeconds(10);

    /** The push service did not take it. Its message has the status, never the endpoint nor what it answered. */
    public static class PushRefused extends RuntimeException {
        PushRefused(String message) {
            super(message);
        }
    }

    private final PushEndpoints endpoints;
    private final Vapid vapid;
    private final JsonMapper json;
    private final Clock clock;
    private final UnaryOperator<URI> route;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
            // A redirect would leave the list of allowed services.
            .followRedirects(HttpClient.Redirect.NEVER).build();

    public WebPushChannel(PushEndpoints endpoints, Vapid vapid, JsonMapper json, Clock clock) {
        this(endpoints, vapid, json, clock, UnaryOperator.identity());
    }

    /** @param route where the request really goes, once the endpoint has been checked: it only changes in the tests */
    WebPushChannel(PushEndpoints endpoints, Vapid vapid, JsonMapper json, Clock clock, UnaryOperator<URI> route) {
        this.endpoints = endpoints;
        this.vapid = vapid;
        this.json = json;
        this.clock = clock;
        this.route = route;
    }

    @Override
    public Result send(Push push) {
        // Again: the list may have changed since it was registered. One that is no longer allowed is no use any more.
        if (!endpoints.allows(push.to().endpoint())) {
            return Result.UNREGISTERED;
        }
        URI endpoint = URI.create(push.to().endpoint());
        HttpRequest request = HttpRequest.newBuilder(route.apply(endpoint)).timeout(TIMEOUT)
                .header("Authorization", vapid.authorization(endpoint, clock.instant()))
                .header("Content-Encoding", "aes128gcm")
                .header("Content-Type", "application/octet-stream")
                .header("TTL", Long.toString(TTL.toSeconds()))
                .header("Urgency", "normal")
                // While the phone is off, a repeated delivery replaces the first one at the service.
                .header("Topic", topic(push.id()))
                .POST(HttpRequest.BodyPublishers.ofByteArray(WebPushEncryption.encrypt(push.to(), content(push))))
                .build();
        int status;
        try {
            status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
        } catch (IOException e) {
            throw new PushRefused("The push service did not answer: " + e.getClass().getSimpleName());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new PushRefused("Interrupted");
        }
        if (status == 404 || status == 410) {
            return Result.UNREGISTERED;
        }
        if (status < 200 || status > 299) {
            throw new PushRefused("The push service answered " + status);
        }
        return Result.SENT;
    }

    /** What the service worker gets. {@code id} is its notification's tag, so that one repeated shows once. */
    private byte[] content(Push push) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", push.id());
        m.put("title", push.title());
        m.put("body", push.body());
        m.put("data", push.data());
        return json.writeValueAsString(m).getBytes(StandardCharsets.UTF_8);
    }

    /** 22 characters of base64url, and at most 32 are allowed. */
    static String topic(UUID id) {
        return P256.encode(ByteBuffer.allocate(16).putLong(id.getMostSignificantBits()).putLong(id.getLeastSignificantBits()).array());
    }
}
