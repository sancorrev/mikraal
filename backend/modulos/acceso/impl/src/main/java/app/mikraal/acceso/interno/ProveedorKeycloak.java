package app.mikraal.acceso.interno;

import app.mikraal.acceso.api.ProveedorDeIdentidad;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import tools.jackson.databind.json.JsonMapper;

/**
 * Adaptador local del proveedor de identidad: la API de administración de Keycloak, con un cliente propio
 * (credenciales de cliente) que solo puede gestionar usuarios. El proveedor de producción está por decidir (D4).
 */
class ProveedorKeycloak implements ProveedorDeIdentidad {

    private final String base;
    private final String realm;
    private final String cliente;
    private final String secreto;
    private final JsonMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    ProveedorKeycloak(String base, String realm, String cliente, String secreto, JsonMapper json) {
        this.base = base.replaceAll("/$", "");
        this.realm = realm;
        this.cliente = cliente;
        this.secreto = secreto;
        this.json = json;
    }

    @Override
    public void cerrarSesiones(String idpSujeto) {
        String token = token();
        HttpRequest r = HttpRequest.newBuilder(URI.create(base + "/admin/realms/" + realm + "/users/"
                        + URLEncoder.encode(idpSujeto, StandardCharsets.UTF_8) + "/logout"))
                .timeout(Duration.ofSeconds(10))
                .header("Authorization", "Bearer " + token)
                .POST(HttpRequest.BodyPublishers.noBody()).build();
        int estado = enviar(r).statusCode();
        if (estado != 204 && estado != 200) {
            throw new IllegalStateException("Keycloak respondió " + estado + " al cerrar sesiones");
        }
    }

    private String token() {
        String cuerpo = "grant_type=client_credentials&client_id=" + URLEncoder.encode(cliente, StandardCharsets.UTF_8)
                        + "&client_secret=" + URLEncoder.encode(secreto, StandardCharsets.UTF_8);
        HttpRequest r = HttpRequest.newBuilder(URI.create(base + "/realms/" + realm + "/protocol/openid-connect/token"))
                .timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(cuerpo)).build();
        HttpResponse<String> respuesta = enviar(r);
        if (respuesta.statusCode() != 200) {
            throw new IllegalStateException("Keycloak respondió " + respuesta.statusCode() + " al pedir token de administración");
        }
        return json.readTree(respuesta.body()).path("access_token").asString();
    }

    private HttpResponse<String> enviar(HttpRequest r) {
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
