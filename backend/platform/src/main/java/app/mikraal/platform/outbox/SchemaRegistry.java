package app.mikraal.platform.outbox;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import tools.jackson.databind.JsonNode;

/**
 * JSON schemas of the events, one per type and version: {@code contracts/events/<type>.json}, packaged in
 * {@code classpath:events/}. Publishing an event without a schema, or that violates it, fails.
 */
public class SchemaRegistry {

    private final Map<String, SchemaValidator> schemas = new HashMap<>();
    private final Set<String> ofAccount = new java.util.HashSet<>();

    public SchemaRegistry() {
        this("classpath*:events/*.json");
    }

    public SchemaRegistry(String pattern) {
        try {
            for (Resource r : new PathMatchingResourcePatternResolver().getResources(pattern)) {
                String name = r.getFilename();
                if (name == null) {
                    continue;
                }
                String type = name.substring(0, name.length() - ".json".length());
                byte[] bytes;
                try (InputStream in = r.getInputStream()) {
                    bytes = in.readAllBytes();
                }
                schemas.put(type, SchemaValidator.of(new java.io.ByteArrayInputStream(bytes)));
                if ("account".equals(tools.jackson.databind.json.JsonMapper.builder().build().readTree(bytes)
                        .path("x-scope").asString(""))) {
                    ofAccount.add(type);
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public Set<String> types() {
        return Set.copyOf(schemas.keySet());
    }

    /** Whether the type is an account event ({@code "x-scope": "account"} in its schema), without group. */
    public boolean isAccount(String type) {
        return ofAccount.contains(type);
    }

    public void validate(String type, JsonNode data) {
        SchemaValidator v = schemas.get(type);
        if (v == null) {
            throw new IllegalArgumentException("No schema for event " + type + " in contracts/events");
        }
        List<String> errors = v.validate(data);
        if (!errors.isEmpty()) {
            // Only the field paths, never their values.
            throw new IllegalArgumentException("Event " + type + " does not match its schema: " + errors);
        }
    }
}
