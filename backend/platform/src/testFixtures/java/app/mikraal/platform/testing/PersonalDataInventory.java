package app.mikraal.platform.testing;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;

import org.yaml.snakeyaml.Yaml;

/** Where the personal data are and what happens to them (package 14): {@code backend/personal-data.yaml}. */
public final class PersonalDataInventory {

    public static final String ERASED = "erased";
    public static final String ANONYMIZED = "anonymized";
    public static final String KEPT = "kept";
    public static final String NONE = "none";

    public record Table(String table, String category, String export, String member, String account, String why) {
    }

    private PersonalDataInventory() {
    }

    public static List<Table> read() {
        try (InputStream in = PersonalDataInventory.class.getClassLoader().getResourceAsStream("personal-data.yaml")) {
            List<Map<String, String>> rows = new Yaml().load(in);
            return rows.stream().map(r -> new Table(r.get("table"), r.get("category"), r.get("export"), r.get("member"), r.get("account"), r.get("why")))
                    .toList();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
