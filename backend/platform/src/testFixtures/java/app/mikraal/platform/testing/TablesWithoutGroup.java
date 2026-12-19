package app.mikraal.platform.testing;

import java.io.InputStream;
import java.util.List;
import java.util.Map;
import org.yaml.snakeyaml.Yaml;

/** Reviewed list of tables without {@code tenant_id}: {@code backend/tables-without-group.yaml}. */
public final class TablesWithoutGroup {

    /** How the table is protected. */
    public enum Rls { NONE, ACCOUNT }

    public record Input(String table, String reason, Rls rls) {

        public boolean applies(String schema, String table) {
            String[] parts = this.table.split("\\.");
            return (parts[0].equals("*") || parts[0].equals(schema)) && parts[1].equals(table);
        }
    }

    private TablesWithoutGroup() {
    }

    @SuppressWarnings("unchecked")
    public static List<Input> read() {
        try (InputStream in = TablesWithoutGroup.class.getClassLoader().getResourceAsStream("tables-without-group.yaml")) {
            List<Map<String, Object>> rows = new Yaml().load(in);
            return rows.stream().map(f -> {
                Object reason = f.get("reason");
                if (reason == null || reason.toString().isBlank()) {
                    throw new IllegalStateException("Table without group and without reason: " + f.get("table"));
                }
                return new Input((String) f.get("table"), reason.toString(),
                        Rls.valueOf(String.valueOf(f.getOrDefault("rls", "none")).toUpperCase()));
            }).toList();
        } catch (java.io.IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }

    public static java.util.Optional<Input> search(List<Input> list, String schema, String table) {
        return list.stream().filter(e -> e.applies(schema, table)).findFirst();
    }
}
