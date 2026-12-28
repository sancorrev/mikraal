package app.mikraal.access.internal;

import app.mikraal.platform.language.Language;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** {@link OidcClient} over HTTP. Its errors never carry the provider's answer, which holds tokens. */
class HttpOidcClient implements OidcClient {

    /** The provider's addresses. The first is for the browser; the others, for this server. */
    record Endpoints(String issuer, URI authorization, URI token, URI revocation, URI jwks) {
    }

    /** Less than what a renewal is reserved for (OidcWebSessions): nobody else renews while this one may still arrive. */
    static final Duration TIMEOUT = Duration.ofSeconds(8);

    private final Endpoints endpoints;
    private final JsonMapper json;
    private final NimbusJwtDecoder keys;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3))
            .followRedirects(HttpClient.Redirect.NEVER).build();

    HttpOidcClient(Endpoints endpoints, JsonMapper json) {
        this.endpoints = endpoints;
        this.json = json;
        this.keys = NimbusJwtDecoder.withJwkSetUri(endpoints.jwks().toString()).build();
        this.keys.setJwtValidator(new DelegatingOAuth2TokenValidator<>(JwtValidators.createDefaultWithIssuer(endpoints.issuer())));
    }

    @Override
    public URI authorizationUrl(Registration web, Request request, String state, String nonce, String codeChallenge) {
        Map<String, String> q = new LinkedHashMap<>();
        q.put("response_type", "code");
        q.put("client_id", web.clientId());
        q.put("redirect_uri", web.redirectUri().toString());
        q.put("scope", "openid email");
        q.put("state", state);
        q.put("nonce", nonce);
        q.put("code_challenge", codeChallenge);
        q.put("code_challenge_method", "S256");
        q.put("ui_locales", Language.current().chain().stream().map(Language::locale)
                .flatMap(l -> Stream.of(l.toLanguageTag(), l.getLanguage())).distinct().collect(Collectors.joining(" ")));
        // Always sent: with it the provider also has to say when the person identified themselves (auth_time).
        q.put("max_age", String.valueOf(request.maxAge().toSeconds()));
        if (request.signUp()) {
            // "Initiating User Registration via OpenID Connect 1.0".
            q.put("prompt", "create");
        } else if (request.maxAge().isZero()) {
            // max_age counts in whole seconds: with 0, somebody who has just signed in to another web would not be asked.
            q.put("prompt", "login");
        }
        return URI.create(endpoints.authorization() + "?" + form(q));
    }

    @Override
    public SignedIn exchange(Registration web, String code, String verifier, String nonce) throws Rejected {
        JsonNode answer = token(web, Map.of("grant_type", "authorization_code", "code", code,
                "redirect_uri", web.redirectUri().toString(), "code_verifier", verifier));
        Jwt id;
        try {
            id = keys.decode(answer.path("id_token").asString(""));
        } catch (JwtException e) {
            throw new Rejected();
        }
        boolean ours = new JwtClaimValidator<List<String>>("aud", aud -> aud != null && aud.contains(web.clientId()))
                .validate(id).getErrors().isEmpty();
        String azp = id.getClaimAsString("azp");
        String sid = id.getClaimAsString("sid");
        Instant identifiedAt = id.getClaimAsInstant("auth_time");
        if (!ours || (azp != null && !azp.equals(web.clientId())) || !nonce.equals(id.getClaimAsString("nonce"))
            || id.getSubject() == null || sid == null || identifiedAt == null || id.getIssuedAt() == null) {
            throw new Rejected();
        }
        return new SignedIn(new Identity(id.getSubject(), sid), Duration.between(identifiedAt, id.getIssuedAt()), tokens(answer));
    }

    @Override
    public Tokens renew(Registration web, String refreshToken) throws Rejected {
        return tokens(token(web, Map.of("grant_type", "refresh_token", "refresh_token", refreshToken)));
    }

    @Override
    public void revoke(Registration web, String refreshToken) {
        HttpResponse<String> r = post(endpoints.revocation(), web, Map.of("token", refreshToken, "token_type_hint", "refresh_token"));
        // 400: the provider no longer knows it, so there is nothing left to end.
        if (r.statusCode() != 200 && r.statusCode() != 400) {
            throw new Unavailable("revocation answered " + r.statusCode());
        }
    }

    @Override
    public boolean isIssuer(String iss) {
        return iss == null || iss.equals(endpoints.issuer());
    }

    private JsonNode token(Registration web, Map<String, String> parameters) throws Rejected {
        HttpResponse<String> r = post(endpoints.token(), web, parameters);
        JsonNode body;
        try {
            body = json.readTree(r.body());
        } catch (JacksonException e) {
            throw new Unavailable("token endpoint answered " + r.statusCode() + " without JSON");
        }
        if (r.statusCode() == 400 && body.path("error").asString("").equals("invalid_grant")) {
            throw new Rejected();
        }
        if (r.statusCode() != 200) {
            throw new Unavailable("token endpoint answered " + r.statusCode());
        }
        return body;
    }

    private static Tokens tokens(JsonNode answer) {
        String access = answer.path("access_token").asString("");
        String refresh = answer.path("refresh_token").asString("");
        if (access.isEmpty() || refresh.isEmpty()) {
            throw new Unavailable("token endpoint answered without tokens");
        }
        long refreshExpires = answer.path("refresh_expires_in").asLong(0);
        return new Tokens(access, refresh, Duration.ofSeconds(answer.path("expires_in").asLong(0)),
                refreshExpires > 0 ? Duration.ofSeconds(refreshExpires) : null);
    }

    private HttpResponse<String> post(URI to, Registration web, Map<String, String> parameters) {
        HttpRequest r = HttpRequest.newBuilder(to).timeout(TIMEOUT)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .header("Authorization", "Basic " + Base64.getEncoder().encodeToString(
                        (encode(web.clientId()) + ":" + encode(web.clientSecret())).getBytes(StandardCharsets.US_ASCII)))
                .POST(HttpRequest.BodyPublishers.ofString(form(parameters))).build();
        try {
            return http.send(r, HttpResponse.BodyHandlers.ofString());
        } catch (IOException e) {
            throw new Unavailable("no answer: " + e.getClass().getSimpleName().toLowerCase(Locale.ROOT));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new Unavailable("interrupted");
        }
    }

    private static String form(Map<String, String> parameters) {
        return parameters.entrySet().stream().map(e -> encode(e.getKey()) + "=" + encode(e.getValue()))
                .collect(Collectors.joining("&"));
    }

    private static String encode(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }
}
