package app.mikraal.platform.email;

import java.net.URI;
import java.time.Clock;
import java.util.Base64;
import java.util.Map;
import java.util.Set;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Package 11. A Google mailbox (Gmail or Workspace), with {@code gmail.send}: it cannot read anything. */
public class GoogleMailbox extends OAuthMailbox {

    private final URI api;
    private final URI revocation;

    /** The endpoints only change in the tests. */
    public GoogleMailbox(String clientId, String clientSecret, URI redirectUri, URI authorization, URI token, URI revocation,
                         URI api, JsonMapper json, Clock clock) {
        super(new Client(clientId, clientSecret, redirectUri), authorization, token, json, clock);
        this.revocation = revocation;
        this.api = api;
    }

    @Override
    public String name() {
        return "google";
    }

    @Override
    protected String scope() {
        return "openid email https://www.googleapis.com/auth/gmail.send";
    }

    @Override
    protected String sendScope() {
        return "https://www.googleapis.com/auth/gmail.send";
    }

    @Override
    protected Set<String> harmlessScopes() {
        return Set.of("openid", "email", "https://www.googleapis.com/auth/userinfo.email");
    }

    /** Without them there is no refresh token, or only the first time. */
    @Override
    protected Map<String, String> authorizationParameters() {
        return Map.of("access_type", "offline", "prompt", "consent");
    }

    @Override
    public void send(String accessToken, String from, String fromName, EmailChannel.Email email) {
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(MimeMessages.bytes(from, fromName, email));
        Answer a = post(URI.create(api + "/gmail/v1/users/me/messages/send"), "application/json", accessToken,
                json.writeValueAsString(Map.of("raw", raw)));
        if (a.status() == 200) {
            return;
        }
        if (a.status() == 401) {
            throw new AccessRefused();
        }
        if (a.status() == 403 && noPermission(a.body().path("error"))) {
            throw new Disconnected();
        }
        throw unavailable(a);
    }

    /** A 403 is also how it says that a quota ran out, which passes. */
    private static boolean noPermission(JsonNode error) {
        for (JsonNode e : error.path("errors")) {
            if ("insufficientPermissions".equals(e.path("reason").asString(""))) {
                return true;
            }
        }
        for (JsonNode d : error.path("details")) {
            if ("ACCESS_TOKEN_SCOPE_INSUFFICIENT".equals(d.path("reason").asString(""))) {
                return true;
            }
        }
        return false;
    }

    @Override
    public void revoke(String credential) {
        forget(credential);
        try {
            post(revocation, "application/x-www-form-urlencoded", null, form(Map.of("token", credential)));
        } catch (Unavailable e) {
            // Deleted here all the same; the group can also remove it from its Google account.
        }
    }
}
