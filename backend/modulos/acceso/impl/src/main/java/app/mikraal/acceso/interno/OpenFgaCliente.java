package app.mikraal.acceso.interno;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Cliente HTTP mínimo de OpenFGA. Al preparar, busca o crea el almacén y sube el modelo si ha cambiado. Si
 * OpenFGA no responde, falla cerrado: {@link PermisosNoDisponibles}.
 */
class OpenFgaCliente {

    record Clave(String usuario, String relacion, String objeto) {
    }

    private final URI base;
    private final String nombreAlmacen;
    private final JsonNode modelo;
    private final JsonMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
    private volatile String almacen;
    private volatile String modeloId;

    OpenFgaCliente(String url, String nombreAlmacen, JsonMapper json) {
        this.base = URI.create(url.endsWith("/") ? url : url + "/");
        this.nombreAlmacen = nombreAlmacen;
        this.json = json;
        try (InputStream in = getClass().getClassLoader().getResourceAsStream("permisos/modelo.json")) {
            this.modelo = json.readTree(in);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    String almacen() {
        return almacen;
    }

    String modeloId() {
        return modeloId;
    }

    synchronized void preparar() {
        String id = null;
        JsonNode lista = get("stores?page_size=100");
        for (JsonNode s : lista.path("stores")) {
            if (nombreAlmacen.equals(s.path("name").asString())) {
                id = s.path("id").asString();
            }
        }
        if (id == null) {
            id = post("stores", Map.of("name", nombreAlmacen)).path("id").asString();
        }
        almacen = id;
        JsonNode ultimo = get("stores/" + almacen + "/authorization-models?page_size=1").path("authorization_models").path(0);
        if (!ultimo.isMissingNode() && mismoModelo(ultimo)) {
            modeloId = ultimo.path("id").asString();
        } else {
            modeloId = post("stores/" + almacen + "/authorization-models", modelo).path("authorization_model_id").asString();
        }
    }

    private boolean mismoModelo(JsonNode existente) {
        return normalizar(existente.path("type_definitions")).equals(normalizar(modelo.path("type_definitions")))
               && existente.path("schema_version").asString().equals(modelo.path("schema_version").asString());
    }

    private JsonNode normalizar(JsonNode n) {
        // El servidor puede devolver campos vacíos que el modelo generado omite.
        return json.readTree(json.writeValueAsString(n).replace(",\"metadata\":null", ""));
    }

    boolean check(Clave clave) {
        ObjectNode cuerpo = json.createObjectNode();
        cuerpo.put("authorization_model_id", modeloId);
        cuerpo.set("tuple_key", clave(clave));
        return post("stores/" + almacen + "/check", cuerpo).path("allowed").asBoolean(false);
    }

    List<String> listObjects(String usuario, String relacion, String tipo) {
        ObjectNode cuerpo = json.createObjectNode();
        cuerpo.put("authorization_model_id", modeloId);
        cuerpo.put("user", usuario);
        cuerpo.put("relation", relacion);
        cuerpo.put("type", tipo);
        List<String> r = new ArrayList<>();
        for (JsonNode o : post("stores/" + almacen + "/list-objects", cuerpo).path("objects")) {
            r.add(o.asString());
        }
        return r;
    }

    void escribir(List<Clave> altas, List<Clave> bajas) {
        if (altas.isEmpty() && bajas.isEmpty()) {
            return;
        }
        // OpenFGA admite hasta 100 cambios por escritura.
        for (int i = 0; i < Math.max(altas.size(), 1); i += 100) {
            List<Clave> trozo = altas.subList(Math.min(i, altas.size()), Math.min(i + 100, altas.size()));
            ObjectNode cuerpo = json.createObjectNode();
            cuerpo.put("authorization_model_id", modeloId);
            if (!trozo.isEmpty()) {
                ObjectNode w = cuerpo.putObject("writes");
                w.put("on_duplicate", "ignore");
                ArrayNode a = w.putArray("tuple_keys");
                trozo.forEach(c -> a.add(clave(c)));
            }
            if (i == 0 && !bajas.isEmpty()) {
                ObjectNode d = cuerpo.putObject("deletes");
                d.put("on_missing", "ignore");
                ArrayNode a = d.putArray("tuple_keys");
                bajas.forEach(c -> a.add(clave(c)));
            }
            if (cuerpo.has("writes") || cuerpo.has("deletes")) {
                post("stores/" + almacen + "/write", cuerpo);
            }
        }
    }

    private ObjectNode clave(Clave c) {
        ObjectNode n = json.createObjectNode();
        n.put("user", c.usuario());
        n.put("relation", c.relacion());
        n.put("object", c.objeto());
        return n;
    }

    private JsonNode get(String ruta) {
        return enviar(HttpRequest.newBuilder(base.resolve(ruta)).GET());
    }

    private JsonNode post(String ruta, Object cuerpo) {
        String texto = cuerpo instanceof JsonNode n ? json.writeValueAsString(n) : json.writeValueAsString(cuerpo);
        return enviar(HttpRequest.newBuilder(base.resolve(ruta))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(texto)));
    }

    private JsonNode enviar(HttpRequest.Builder peticion) {
        try {
            HttpResponse<String> r = http.send(peticion.timeout(Duration.ofSeconds(5)).build(),
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (r.statusCode() / 100 != 2) {
                throw new PermisosNoDisponibles("OpenFGA respondió " + r.statusCode() + ": " + r.body());
            }
            return json.readTree(r.body());
        } catch (IOException e) {
            throw new PermisosNoDisponibles("OpenFGA no responde: " + e.getClass().getSimpleName());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new PermisosNoDisponibles("Interrumpido");
        }
    }

    static String codificar(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }
}
