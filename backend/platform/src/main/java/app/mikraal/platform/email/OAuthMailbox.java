package app.mikraal.platform.email;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 11. What Google and Microsoft share: the authorization code flow with PKCE, the refresh token and the access
 * token, which lives only in memory. What each one asks, answers and calls its errors is in its own class.
 */
abstract class OAuthMailbox implements MailboxProvider {

    /** @param clientSecret this installation's, from its secrets @param redirectUri the page of the kraal web */
    record Client(String id, String clientSecret, URI redirectUri) {
        @Override
        public String toString() {
            return "Client[hidden]";
        }
    }

    protected record Answer(int status, JsonNode body) {
    }

    private record Kept(String token, Instant until) {
    }

    private static final Duration TIMEOUT = Duration.ofSeconds(10);
    /** Renewed a little before it expires. */
    private static final Duration MARGIN = Duration.ofMinutes(2);
    private static final Pattern ADDRESS = Pattern.compile("[^\\s@<>\",;:]{1,64}@[^\\s@<>\",;:]{1,190}");

    protected final Client client;
    protected final JsonMapper json;
    private final URI authorizationEndpoint;
    private final URI tokenEndpoint;
    private final Clock clock;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    /** By the hash of the credential: the credential itself is not kept here. */
    private final Map<String, Kept> accesses = new HashMap<>();

    OAuthMailbox(Client client, URI authorizationEndpoint, URI tokenEndpoint, JsonMapper json, Clock clock) {
        this.client = client;
        this.authorizationEndpoint = authorizationEndpoint;
        this.tokenEndpoint = tokenEndpoint;
        this.json = json;
        this.clock = clock;
    }

    /** What is asked for: sending, going on without the person, and which address it is. */
    protected abstract String scope();

    /** As {@link #normal} leaves them. */
    protected abstract String sendScope();

    protected abstract Set<String> harmlessScopes();

    /** A permission as the provider writes it back. */
    protected String normal(String scope) {
        return scope.toLowerCase(Locale.ROOT);
    }

    protected abstract Map<String, String> authorizationParameters();

    // --- Connecting -------------------------------------------------------------------------------------------

    @Override
    public URI authorizationUrl(String state, String challenge) {
        Map<String, String> q = new LinkedHashMap<>();
        q.put("response_type", "code");
        q.put("client_id", client.id());
        q.put("redirect_uri", client.redirectUri().toString());
        q.put("scope", scope());
        q.put("state", state);
        q.put("code_challenge", challenge);
        q.put("code_challenge_method", "S256");
        q.putAll(authorizationParameters());
        return URI.create(authorizationEndpoint + "?" + form(q));
    }

    @Override
    public Connection connect(String code, String verifier) {
        Answer a = token(Map.of("grant_type", "authorization_code", "code", code, "redirect_uri", client.redirectUri().toString(),
                "code_verifier", verifier));
        if (a.status() != 200) {
            if (Set.of("invalid_grant", "invalid_request").contains(error(a))) {
                throw new Rejected("code");
            }
            throw unavailable(a);
        }
        String credential = a.body().path("refresh_token").asString("");
        Set<String> granted = Arrays.stream(a.body().path("scope").asString("").split("\\s+")).filter(s -> !s.isEmpty())
                .map(this::normal).collect(Collectors.toCollection(TreeSet::new));
        // Exactly the permission to send: with one to read, what is stored here would open the group's mail.
        boolean send = granted.remove(sendScope());
        granted.removeAll(harmlessScopes());
        // It is dropped, not revoked: at Google that would also cancel the one this group may already have connected.
        if (!send || !granted.isEmpty() || credential.isEmpty()) {
            throw new Rejected("permission");
        }
        String address = address(a.body().path("id_token").asString(""));
        keep(credential, a);
        return new Connection(address, credential);
    }

    /**
     * From the id_token. It arrives from the token endpoint itself over TLS, so its signature adds nothing (OpenID
     * Connect Core, 3.1.3.7); its audience is checked.
     */
    private String address(String idToken) {
        String[] parts = idToken.split("\\.");
        if (parts.length == 3) {
            try {
                JsonNode claims = json.readTree(Base64.getUrlDecoder().decode(parts[1]));
                if (client.id().equals(claims.path("aud").asString(""))) {
                    for (String claim : new String[] {"email", "preferred_username"}) {
                        String address = claims.path(claim).asString("");
                        if (ADDRESS.matcher(address).matches()) {
                            return address;
                        }
                    }
                }
            } catch (RuntimeException e) {
                // Not readable: the same as not having it.
            }
        }
        throw new Rejected("code");
    }

    // --- Access -----------------------------------------------------------------------------------------------

    @Override
    public Access access(String credential) {
        synchronized (accesses) {
            Kept k = accesses.get(hash(credential));
            if (k != null && clock.instant().isBefore(k.until())) {
                return new Access(k.token(), null);
            }
        }
        Answer a = token(Map.of("grant_type", "refresh_token", "refresh_token", credential));
        if (a.status() != 200) {
            if (lost().contains(error(a))) {
                throw new Disconnected();
            }
            throw unavailable(a);
        }
        String renewed = a.body().path("refresh_token").asString("");
        boolean changed = !renewed.isEmpty() && !renewed.equals(credential);
        return new Access(keep(changed ? renewed : credential, a), changed ? renewed : null);
    }

    /** The errors of the token endpoint that say the permission is gone. */
    protected Set<String> lost() {
        return Set.of("invalid_grant");
    }

    private String keep(String credential, Answer a) {
        String token = a.body().path("access_token").asString("");
        if (token.isEmpty()) {
            throw new Unavailable("no access token");
        }
        Instant until = clock.instant().plusSeconds(a.body().path("expires_in").asLong(0)).minus(MARGIN);
        synchronized (accesses) {
            accesses.values().removeIf(k -> !clock.instant().isBefore(k.until()));
            accesses.put(hash(credential), new Kept(token, until));
        }
        return token;
    }

    @Override
    public void forget(String credential) {
        synchronized (accesses) {
            accesses.remove(hash(credential));
        }
    }

    private static String hash(String credential) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(credential.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    // --- HTTP -------------------------------------------------------------------------------------------------

    private Answer token(Map<String, String> fields) {
        Map<String, String> all = new LinkedHashMap<>(fields);
        all.put("client_id", client.id());
        all.put("client_secret", client.clientSecret());
        return post(tokenEndpoint, "application/x-www-form-urlencoded", null, form(all));
    }

    protected Answer post(URI to, String type, String accessToken, String body) {
        HttpRequest.Builder b = HttpRequest.newBuilder(to).timeout(TIMEOUT).header("Content-Type", type)
                .header("Accept", "application/json").POST(HttpRequest.BodyPublishers.ofString(body));
        if (accessToken != null) {
            b.header("Authorization", "Bearer " + accessToken);
        }
        try {
            HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
            JsonNode answer;
            try {
                answer = json.readTree(r.body() == null || r.body().isBlank() ? "{}" : r.body());
            } catch (RuntimeException e) {
                answer = json.createObjectNode();
            }
            return new Answer(r.statusCode(), answer);
        } catch (IOException e) {
            throw new Unavailable(e.getClass().getSimpleName());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new Unavailable("interrupted");
        }
    }

    private static String error(Answer a) {
        return a.body().path("error").asString("");
    }

    /** With the status only: what the provider wrote stays out. */
    protected static Unavailable unavailable(Answer a) {
        return new Unavailable("status " + a.status());
    }

    protected static String form(Map<String, String> fields) {
        return fields.entrySet().stream().map(e -> encode(e.getKey()) + "=" + encode(e.getValue())).collect(Collectors.joining("&"));
    }

    private static String encode(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }
}
