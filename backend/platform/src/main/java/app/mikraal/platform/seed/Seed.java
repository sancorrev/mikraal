package app.mikraal.platform.seed;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.SafeConstructor;

/**
 * Synthetic data from {@code infra/local/seed/seed.yaml}. All invented, with @example.com emails.
 * Each module loads its own part with its {@link Seeder}.
 */
public final class Seed {

    private final Map<String, Object> root;

    private Seed(Map<String, Object> root) {
        this.root = root;
    }

    public static Seed fromClasspath() {
        try (InputStream in = Seed.class.getClassLoader().getResourceAsStream("seed/seed.yaml")) {
            if (in == null) {
                throw new IllegalStateException("seed/seed.yaml is not on the classpath");
            }
            return from(in);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @SuppressWarnings("unchecked")
    public static Seed from(InputStream in) {
        // Dates are read as text: the safe constructor does not create arbitrary Java types.
        Yaml yaml = new Yaml(new SafeConstructor(new LoaderOptions()));
        Object read = yaml.load(in);
        return new Seed((Map<String, Object>) read);
    }

    public List<Node> list(String key) {
        return new Node(root).list(key);
    }

    /** A YAML map with typed reads. */
    public record Node(Map<String, Object> data) {

        public String text(String key) {
            Object v = data.get(key);
            if (v == null) {
                throw new IllegalStateException("Missing «" + key + "» in the seed: " + data.keySet());
            }
            return v.toString();
        }

        public String textOr(String key, String byDefault) {
            Object v = data.get(key);
            return v == null ? byDefault : v.toString();
        }

        public UUID id(String key) {
            return UUID.fromString(text(key));
        }

        public int integer(String key) {
            return Integer.parseInt(text(key));
        }

        public LocalDate date(String key) {
            Object v = data.get(key);
            if (v instanceof java.util.Date d) {
                return d.toInstant().atZone(java.time.ZoneOffset.UTC).toLocalDate();
            }
            return LocalDate.parse(text(key));
        }

        public boolean has(String key) {
            return data.containsKey(key);
        }

        @SuppressWarnings("unchecked")
        public List<Node> list(String key) {
            Object v = data.get(key);
            if (v == null) {
                return List.of();
            }
            return ((List<Map<String, Object>>) v).stream().map(Node::new).toList();
        }

        @SuppressWarnings("unchecked")
        public Node node(String key) {
            Object v = data.get(key);
            if (v == null) {
                throw new IllegalStateException("Seed: missing " + key);
            }
            return new Node((Map<String, Object>) v);
        }

        @SuppressWarnings("unchecked")
        public List<String> texts(String key) {
            Object v = data.get(key);
            return v == null ? List.of() : ((List<Object>) v).stream().map(Object::toString).toList();
        }
    }
}
