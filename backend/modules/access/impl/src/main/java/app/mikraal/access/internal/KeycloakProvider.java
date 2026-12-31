package app.mikraal.access.internal;

import app.mikraal.access.api.IdentityProvider;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import tools.jackson.databind.json.JsonMapper;

/**
 * Local adapter of the identity provider: the Keycloak admin API, with a dedicated client
 * (client credentials) that can only manage users. The production provider is still to be decided (D4).
 */
class KeycloakProvider implements IdentityProvider {

    private final String base;
    private final String realm;
    private final String client;
    private final String secret;
    private final JsonMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    KeycloakProvider(String base, String realm, String client, String secret, JsonMapper json) {
        this.base = base.replaceAll("/$", "");
        this.realm = realm;
        this.client = client;
        this.secret = secret;
        this.json = json;
    }

    @Override
    public void closeSessions(String idpSubject) {
        int status = admin("POST", "/users/" + URLEncoder.encode(idpSubject, StandardCharsets.UTF_8) + "/logout");
        if (status != 204 && status != 200) {
            throw new IllegalStateException("Keycloak responded " + status + " when closing sessions");
        }
    }

    @Override
    public void closeSession(String sid) {
        int status = admin("DELETE", "/sessions/" + URLEncoder.encode(sid, StandardCharsets.UTF_8));
        // 404: it had already ended.
        if (status != 204 && status != 200 && status != 404) {
            throw new IllegalStateException("Keycloak responded " + status + " when closing a session");
        }
    }

    @Override
    public void deleteUser(String idpSubject) {
        int status = admin("DELETE", "/users/" + URLEncoder.encode(idpSubject, StandardCharsets.UTF_8));
        if (status != 204 && status != 200 && status != 404) {
            throw new IllegalStateException("Keycloak responded " + status + " when deleting a user");
        }
    }

    private int admin(String method, String path) {
        return submit(HttpRequest.newBuilder(URI.create(base + "/admin/realms/" + realm + path))
                .timeout(Duration.ofSeconds(10))
                .header("Authorization", "Bearer " + token())
                .method(method, HttpRequest.BodyPublishers.noBody()).build()).statusCode();
    }

    private String token() {
        String body = "grant_type=client_credentials&client_id=" + URLEncoder.encode(client, StandardCharsets.UTF_8)
                        + "&client_secret=" + URLEncoder.encode(secret, StandardCharsets.UTF_8);
        HttpRequest r = HttpRequest.newBuilder(URI.create(base + "/realms/" + realm + "/protocol/openid-connect/token"))
                .timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(body)).build();
        HttpResponse<String> response = submit(r);
        if (response.statusCode() != 200) {
            throw new IllegalStateException("Keycloak responded " + response.statusCode() + " when requesting an admin token");
        }
        return json.readTree(response.body()).path("access_token").asString();
    }

    private HttpResponse<String> submit(HttpRequest r) {
        try {
            return http.send(r, HttpResponse.BodyHandlers.ofString());
        } catch (java.io.IOException e) {
            throw new java.io.UncheckedIOException(e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }
}
