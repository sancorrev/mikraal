package app.mikraal.platform.email;

import java.net.URI;
import java.time.Clock;
import java.util.Base64;
import java.util.Map;
import java.util.Set;
import tools.jackson.databind.json.JsonMapper;

/** Package 11. A Microsoft mailbox (Microsoft 365 or Outlook), with {@code Mail.Send}: it cannot read anything. */
public class MicrosoftMailbox extends OAuthMailbox {

    private static final String GRAPH = "https://graph.microsoft.com/";

    private final URI api;

    /** The endpoints only change in the tests. */
    public MicrosoftMailbox(String clientId, String clientSecret, URI redirectUri, URI authorization, URI token, URI api,
                            JsonMapper json, Clock clock) {
        super(new Client(clientId, clientSecret, redirectUri), authorization, token, json, clock);
        this.api = api;
    }

    @Override
    public String name() {
        return "microsoft";
    }

    @Override
    protected String scope() {
        return "openid email offline_access https://graph.microsoft.com/Mail.Send";
    }

    @Override
    protected String sendScope() {
        return "mail.send";
    }

    @Override
    protected Set<String> harmlessScopes() {
        return Set.of("openid", "email", "profile", "offline_access");
    }

    /** With or without the address of the API in front. */
    @Override
    protected String normal(String scope) {
        String s = super.normal(scope);
        return s.startsWith(GRAPH) ? s.substring(GRAPH.length()) : s;
    }

    @Override
    protected Map<String, String> authorizationParameters() {
        return Map.of("response_mode", "query", "prompt", "select_account");
    }

    @Override
    protected Set<String> lost() {
        return Set.of("invalid_grant", "interaction_required", "consent_required", "login_required");
    }

    @Override
    public void send(String accessToken, String from, String fromName, EmailChannel.Email email) {
        Answer a = post(URI.create(api + "/v1.0/me/sendMail"), "text/plain", accessToken,
                Base64.getEncoder().encodeToString(MimeMessages.bytes(from, fromName, email)));
        switch (a.status()) {
            case 202 -> {
            }
            case 401 -> throw new AccessRefused();
            case 403 -> {
                if ("ErrorAccessDenied".equals(a.body().path("error").path("code").asString(""))) {
                    throw new Disconnected();
                }
                throw unavailable(a);
            }
            default -> throw unavailable(a);
        }
    }

    /** Microsoft has no way to revoke one application's permission: the group removes it from its account. */
    @Override
    public void revoke(String credential) {
        forget(credential);
    }
}
