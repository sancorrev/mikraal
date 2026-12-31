package app.mikraal.access.internal;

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
import java.util.concurrent.ThreadLocalRandom;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Minimal OpenFGA HTTP client. On prepare, it finds or creates the store and uploads the model if it changed. If
 * OpenFGA does not respond, it fails closed: {@link PermissionsUnavailable}.
 */
class OpenFgaClient {

    record Key(String user, String relation, String object) {
    }

    static final int WRITE_ATTEMPTS = 5;
    /** What OpenFGA accepts in a batch by default. */
    static final int BATCH = 50;

    private final URI base;
    private final String storeName;
    private final JsonNode model;
    private final JsonMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
    private volatile String store;
    private volatile String modelId;

    OpenFgaClient(String url, String storeName, JsonMapper json) {
        this.base = URI.create(url.endsWith("/") ? url : url + "/");
        this.storeName = storeName;
        this.json = json;
        try (InputStream in = getClass().getClassLoader().getResourceAsStream("permissions/model.json")) {
            this.model = json.readTree(in);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    String store() {
        return store;
    }

    String modelId() {
        return modelId;
    }

    synchronized void prepare() {
        String id = null;
        JsonNode list = get("stores?page_size=100");
        for (JsonNode s : list.path("stores")) {
            if (storeName.equals(s.path("name").asString())) {
                id = s.path("id").asString();
            }
        }
        if (id == null) {
            id = post("stores", Map.of("name", storeName)).path("id").asString();
        }
        store = id;
        JsonNode last = get("stores/" + store + "/authorization-models?page_size=1").path("authorization_models").path(0);
        if (!last.isMissingNode() && sameModel(last)) {
            modelId = last.path("id").asString();
        } else {
            modelId = post("stores/" + store + "/authorization-models", model).path("authorization_model_id").asString();
        }
    }

    private boolean sameModel(JsonNode existing) {
        return normalize(existing.path("type_definitions")).equals(normalize(model.path("type_definitions")))
               && existing.path("schema_version").asString().equals(model.path("schema_version").asString());
    }

    private JsonNode normalize(JsonNode n) {
        // The server may return empty fields that the generated model omits.
        return json.readTree(json.writeValueAsString(n).replace(",\"metadata\":null", ""));
    }

    boolean check(Key key) {
        ObjectNode body = json.createObjectNode();
        body.put("authorization_model_id", modelId);
        body.set("tuple_key", key(key));
        return post("stores/" + store + "/check", body).path("allowed").asBoolean(false);
    }

    /** Several at once, in the same order. Anything but a clear answer to each one fails closed. */
    List<Boolean> check(List<Key> keys) {
        if (keys.size() == 1) {
            return List.of(check(keys.get(0)));
        }
        List<Boolean> r = new ArrayList<>();
        for (int i = 0; i < keys.size(); i += BATCH) {
            List<Key> chunk = keys.subList(i, Math.min(i + BATCH, keys.size()));
            ObjectNode body = json.createObjectNode();
            body.put("authorization_model_id", modelId);
            ArrayNode checks = body.putArray("checks");
            for (int j = 0; j < chunk.size(); j++) {
                ObjectNode c = checks.addObject();
                c.set("tuple_key", key(chunk.get(j)));
                c.put("correlation_id", "c" + j);
            }
            JsonNode result = post("stores/" + store + "/batch-check", body).path("result");
            for (int j = 0; j < chunk.size(); j++) {
                JsonNode one = result.path("c" + j);
                if (one.isMissingNode() || one.has("error")) {
                    throw new PermissionsUnavailable("OpenFGA left a check of a batch without an answer");
                }
                r.add(one.path("allowed").asBoolean(false));
            }
        }
        return r;
    }

    List<String> listObjects(String user, String relation, String type) {
        ObjectNode body = json.createObjectNode();
        body.put("authorization_model_id", modelId);
        body.put("user", user);
        body.put("relation", relation);
        body.put("type", type);
        List<String> r = new ArrayList<>();
        for (JsonNode obj : post("stores/" + store + "/list-objects", body).path("objects")) {
            r.add(obj.asString());
        }
        return r;
    }

    /** The types something can be related to. */
    List<String> types() {
        List<String> r = new ArrayList<>();
        for (JsonNode t : model.path("type_definitions")) {
            if (!t.path("relations").isEmpty()) {
                r.add(t.path("type").asString());
            }
        }
        return r;
    }

    /** The tuples written, not what they imply. @param user null: anybody's @param object an object, or {@code type:} for all of a type */
    List<Key> read(String user, String object) {
        List<Key> r = new ArrayList<>();
        String next = "";
        do {
            ObjectNode body = json.createObjectNode();
            ObjectNode key = body.putObject("tuple_key");
            if (user != null) {
                key.put("user", user);
            }
            key.put("object", object);
            body.put("page_size", 100);
            if (!next.isEmpty()) {
                body.put("continuation_token", next);
            }
            JsonNode page = post("stores/" + store + "/read", body);
            for (JsonNode t : page.path("tuples")) {
                JsonNode k = t.path("key");
                r.add(new Key(k.path("user").asString(), k.path("relation").asString(), k.path("object").asString()));
            }
            next = page.path("continuation_token").asString("");
        } while (!next.isEmpty());
        return r;
    }

    void write(List<Key> registrations, List<Key> withdrawals) {
        if (registrations.isEmpty() && withdrawals.isEmpty()) {
            return;
        }
        // OpenFGA accepts up to 100 changes per write.
        for (int i = 0; i < Math.max(registrations.size(), 1); i += 100) {
            List<Key> chunk = registrations.subList(Math.min(i, registrations.size()), Math.min(i + 100, registrations.size()));
            ObjectNode body = json.createObjectNode();
            body.put("authorization_model_id", modelId);
            if (!chunk.isEmpty()) {
                ObjectNode w = body.putObject("writes");
                w.put("on_duplicate", "ignore");
                ArrayNode a = w.putArray("tuple_keys");
                chunk.forEach(c -> a.add(key(c)));
            }
            if (i == 0 && !withdrawals.isEmpty()) {
                ObjectNode d = body.putObject("deletes");
                d.put("on_missing", "ignore");
                ArrayNode a = d.putArray("tuple_keys");
                withdrawals.forEach(c -> a.add(key(c)));
            }
            if (body.has("writes") || body.has("deletes")) {
                writeChunk(body);
            }
        }
    }

    /**
     * Two writes of the same tuple at once: OpenFGA aborts one with a 409. It is not an outage and the write is
     * idempotent (duplicates and missing ones are ignored), so it is repeated after a short, random pause.
     */
    private void writeChunk(ObjectNode body) {
        for (int attempt = 1; ; attempt++) {
            try {
                post("stores/" + store + "/write", body);
                return;
            } catch (WriteConflict e) {
                if (attempt == WRITE_ATTEMPTS) {
                    throw e;
                }
                pause(ThreadLocalRandom.current().nextLong(5, 20L * attempt));
            }
        }
    }

    private static void pause(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new PermissionsUnavailable("Interrupted");
        }
    }

    private static final class WriteConflict extends PermissionsUnavailable {
        WriteConflict() {
            super("OpenFGA aborted a write because of a conflict");
        }
    }

    private ObjectNode key(Key c) {
        ObjectNode n = json.createObjectNode();
        n.put("user", c.user());
        n.put("relation", c.relation());
        n.put("object", c.object());
        return n;
    }

    private JsonNode get(String path) {
        return submit(HttpRequest.newBuilder(base.resolve(path)).GET());
    }

    private JsonNode post(String path, Object body) {
        String text = body instanceof JsonNode n ? json.writeValueAsString(n) : json.writeValueAsString(body);
        return submit(HttpRequest.newBuilder(base.resolve(path))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(text)));
    }

    private JsonNode submit(HttpRequest.Builder request) {
        try {
            HttpResponse<String> r = http.send(request.timeout(Duration.ofSeconds(5)).build(),
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (r.statusCode() == 409) {
                throw new WriteConflict();
            }
            if (r.statusCode() / 100 != 2) {
                throw new PermissionsUnavailable("OpenFGA responded " + r.statusCode() + ": " + r.body());
            }
            return json.readTree(r.body());
        } catch (IOException e) {
            throw new PermissionsUnavailable("OpenFGA does not respond: " + e.getClass().getSimpleName());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new PermissionsUnavailable("Interrumpido");
        }
    }

    static String encode(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }
}
