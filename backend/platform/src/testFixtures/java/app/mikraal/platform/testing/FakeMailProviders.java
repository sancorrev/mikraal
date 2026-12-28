package app.mikraal.platform.testing;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Package 11. A server that answers like Google and Microsoft for a mailbox: tokens, revocation and sending, written
 * from their public documentation. It is not them: passing against it does not say it works with the real services.
 */
public final class FakeMailProviders implements AutoCloseable {

    public static final String CLIENT_ID = "test-client";
    public static final String CLIENT_SECRET = "test-client-secret";
    public static final String GOOGLE_SEND = "openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/gmail.send";
    public static final String MICROSOFT_SEND = "openid profile email https://graph.microsoft.com/Mail.Send";

    /** @param mime the whole message, decoded */
    public record Sent(String provider, String address, String mime) {
    }

    private record Consent(String address, String scope, String challenge, String redirect) {
    }

    private record Failure(int status, String body, AtomicInteger times) {
    }

    private final HttpServer server;
    private final Map<String, Consent> codes = new ConcurrentHashMap<>();
    /** Refresh token -> address. */
    private final Map<String, String> credentials = new ConcurrentHashMap<>();
    /** Access token -> address. */
    private final Map<String, String> accesses = new ConcurrentHashMap<>();
    private volatile Failure failure;
    public final List<Sent> sent = new CopyOnWriteArrayList<>();
    public final List<String> revoked = new CopyOnWriteArrayList<>();
    public final AtomicInteger refreshes = new AtomicInteger();
    /** Every secret that went through here: none may be in a log or an answer. */
    public final Set<String> secrets = ConcurrentHashMap.newKeySet();

    public FakeMailProviders() {
        try {
            server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        server.setExecutor(Executors.newCachedThreadPool(r -> {
            Thread t = new Thread(r, "fake-mail-providers");
            t.setDaemon(true);
            return t;
        }));
        server.createContext("/", this::handle);
        server.start();
    }

    public URI url(String path) {
        return URI.create("http://localhost:" + server.getAddress().getPort() + path);
    }

    /** What the person does on the provider's page; returns the code it goes back with. */
    public String consent(URI authorizationUrl, String address, String scope) {
        Map<String, String> q = fields(authorizationUrl.getRawQuery());
        String code = secret("code-");
        codes.put(code, new Consent(address, scope, q.get("code_challenge"), q.get("redirect_uri")));
        return code;
    }

    /** The group removes the permission from its account. */
    public void removePermission(String address) {
        credentials.values().removeIf(address::equals);
        accesses.values().removeIf(address::equals);
    }

    /** The access tokens expire before they said. */
    public void expireAccesses() {
        accesses.clear();
    }

    /** The next {@code times} requests with an access token, or for a new one, are answered with this. */
    public void fail(int status, String body, int times) {
        failure = new Failure(status, body, new AtomicInteger(times));
    }

    public void reset() {
        failure = null;
        sent.clear();
        revoked.clear();
        refreshes.set(0);
    }

    private void handle(HttpExchange x) throws IOException {
        String body = new String(x.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        String path = x.getRequestURI().getPath();
        String provider = path.startsWith("/google/") ? "google" : "microsoft";
        Failure f = failure;
        if (path.endsWith("/revoke")) {
            String token = fields(body).get("token");
            revoked.add(token);
            removePermission(credentials.getOrDefault(token, ""));
            answer(x, 200, "{}");
        } else if (f != null && f.times().getAndDecrement() > 0) {
            answer(x, f.status(), f.body());
        } else if (path.endsWith("/token")) {
            token(x, provider, fields(body));
        } else {
            send(x, provider, path, body);
        }
    }

    private void token(HttpExchange x, String provider, Map<String, String> f) throws IOException {
        if (!CLIENT_ID.equals(f.get("client_id")) || !CLIENT_SECRET.equals(f.get("client_secret"))) {
            answer(x, 401, "{\"error\":\"invalid_client\"}");
            return;
        }
        String address;
        String scope;
        String credential;
        if ("authorization_code".equals(f.get("grant_type"))) {
            Consent c = codes.remove(f.getOrDefault("code", ""));
            if (c == null || !c.challenge().equals(challenge(f.get("code_verifier"))) || !c.redirect().equals(f.get("redirect_uri"))) {
                answer(x, 400, "{\"error\":\"invalid_grant\",\"error_description\":\"Bad code of " + (c == null ? "" : c.address()) + "\"}");
                return;
            }
            address = c.address();
            scope = c.scope();
            credential = secret("refresh-");
            credentials.put(credential, address);
        } else {
            refreshes.incrementAndGet();
            String old = f.getOrDefault("refresh_token", "");
            address = credentials.get(old);
            if (address == null) {
                answer(x, 400, "{\"error\":\"invalid_grant\",\"error_description\":\"Token has been expired or revoked.\"}");
                return;
            }
            scope = "";
            credential = null;
            if ("microsoft".equals(provider)) {
                // Stricter than Microsoft, which lets the old one live: if the new one were not saved, it would show.
                credentials.remove(old);
                credential = secret("refresh-");
                credentials.put(credential, address);
            }
        }
        String access = secret("access-");
        accesses.put(access, address);
        String claims = "{\"aud\":\"" + CLIENT_ID + "\",\"" + ("google".equals(provider) ? "email" : "preferred_username") + "\":\""
                + address + "\"}";
        String id = "e30." + Base64.getUrlEncoder().withoutPadding().encodeToString(claims.getBytes(StandardCharsets.UTF_8)) + ".c2ln";
        answer(x, 200, "{\"access_token\":\"" + access + "\",\"expires_in\":3599,\"token_type\":\"Bearer\",\"scope\":\"" + scope + "\""
                + (credential == null ? "" : ",\"refresh_token\":\"" + credential + "\"") + ",\"id_token\":\"" + id + "\"}");
    }

    private void send(HttpExchange x, String provider, String path, String body) throws IOException {
        String authorization = String.valueOf(x.getRequestHeaders().getFirst("Authorization"));
        String address = accesses.get(authorization.replace("Bearer ", ""));
        if (address == null) {
            answer(x, 401, "{\"error\":{\"code\":401,\"message\":\"Invalid credentials\"}}");
        } else if (path.equals("/google/gmail/v1/users/me/messages/send")) {
            Matcher m = Pattern.compile("\"raw\"\\s*:\\s*\"([A-Za-z0-9_-]+)\"").matcher(body);
            if (!m.find()) {
                answer(x, 400, "{}");
                return;
            }
            sent.add(new Sent(provider, address, new String(Base64.getUrlDecoder().decode(m.group(1)), StandardCharsets.UTF_8)));
            answer(x, 200, "{\"id\":\"1\"}");
        } else if (path.equals("/microsoft/v1.0/me/sendMail") && "text/plain".equals(x.getRequestHeaders().getFirst("Content-Type"))) {
            sent.add(new Sent(provider, address, new String(Base64.getDecoder().decode(body), StandardCharsets.UTF_8)));
            answer(x, 202, "");
        } else {
            answer(x, 404, "{}");
        }
    }

    private String secret(String prefix) {
        String s = prefix + UUID.randomUUID();
        secrets.add(s);
        return s;
    }

    private static String challenge(String verifier) {
        try {
            return Base64.getUrlEncoder().withoutPadding().encodeToString(MessageDigest.getInstance("SHA-256")
                    .digest(String.valueOf(verifier).getBytes(StandardCharsets.US_ASCII)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    public static Map<String, String> fields(String form) {
        Map<String, String> r = new HashMap<>();
        for (String pair : form.split("&")) {
            int i = pair.indexOf('=');
            if (i > 0) {
                r.put(URLDecoder.decode(pair.substring(0, i), StandardCharsets.UTF_8),
                        URLDecoder.decode(pair.substring(i + 1), StandardCharsets.UTF_8));
            }
        }
        return r;
    }

    private static void answer(HttpExchange x, int status, String body) throws IOException {
        byte[] b = body.getBytes(StandardCharsets.UTF_8);
        x.getResponseHeaders().add("Content-Type", "application/json");
        x.sendResponseHeaders(status, b.length == 0 ? -1 : b.length);
        if (b.length > 0) {
            x.getResponseBody().write(b);
        }
        x.close();
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
