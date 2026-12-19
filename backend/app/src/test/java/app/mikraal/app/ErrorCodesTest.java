package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;

/**
 * Error codes are stable and all of them are in contracts/errors.yaml, which is the source for the apps. A
 * new backend code without a catalog entry, or with another HTTP status, breaks the build; and the catalog
 * has no codes the backend does not use (except those marked as retired).
 */
class ErrorCodesTest {

    static final Path ROOT = Path.of(System.getProperty("mikraal.root"));
    // super("code", 409) | new BusinessError("code", 409 | Problems.of(..., "code") | case 401 -> "code"
    static final Pattern WITH_STATUS = Pattern.compile("(?:super|new\\s+BusinessError)\\(\\s*\"([a-z0-9-]+)\"\\s*,\\s*(\\d{3})");
    static final Pattern OF_STATUS = Pattern.compile("case\\s+(\\d{3})\\s*->\\s*\"([a-z0-9-]+)\"");
    static final Pattern DEFAULT = Pattern.compile("[A-Z_]+_CODE\\s*=\\s*\"([a-z0-9-]+)\"");

    @SuppressWarnings("unchecked")
    static Map<String, Map<String, Object>> catalog() throws Exception {
        Map<String, Object> doc = new Yaml().load(Files.readString(ROOT.resolve("contracts/errors.yaml")));
        return (Map<String, Map<String, Object>>) doc.get("codes");
    }

    /** code -> status (or -1 if the status is not visible in the source code). */
    static Map<String, Integer> usedInBackend() throws Exception {
        Map<String, Integer> r = new TreeMap<>();
        try (Stream<Path> sources = Files.walk(ROOT.resolve("backend"))) {
            for (Path f : sources.filter(p -> p.toString().endsWith(".java") && p.toString().contains("/src/main/")).toList()) {
                String text = Files.readString(f);
                Matcher m = WITH_STATUS.matcher(text);
                while (m.find()) {
                    r.put(m.group(1), Integer.parseInt(m.group(2)));
                }
                m = OF_STATUS.matcher(text);
                while (m.find()) {
                    r.put(m.group(2), Integer.parseInt(m.group(1)));
                }
                m = DEFAULT.matcher(text);
                while (m.find()) {
                    r.putIfAbsent(m.group(1), -1);
                }
            }
        }
        return r;
    }

    @Test
    void every_backend_code_is_in_the_catalog_with_its_status() throws Exception {
        Map<String, Map<String, Object>> catalog = catalog();
        usedInBackend().forEach((code, status) -> {
            assertThat(catalog).as("«%s» missing in contracts/errors.yaml", code).containsKey(code);
            if (status > 0) {
                assertThat(catalog.get(code).get("status")).as("status of %s", code).isEqualTo(status);
            }
        });
    }

    @Test
    void the_catalog_has_no_unused_codes() throws Exception {
        Map<String, Integer> used = usedInBackend();
        catalog().forEach((code, c) -> {
            if (!c.containsKey("retired")) {
                assertThat(used).as("«%s» is in the catalog and the backend does not use it", code).containsKey(code);
            }
        });
    }

    @Test
    void the_search_finds_the_known_codes() throws Exception {
        // Positive control: if the pattern stopped finding codes, the two tests above would pass vacuously.
        assertThat(usedInBackend()).containsKeys("forbidden", "no-active-group", "unauthenticated",
                "internal-error", "app-version-unsupported", "app-version-required");
    }
}
