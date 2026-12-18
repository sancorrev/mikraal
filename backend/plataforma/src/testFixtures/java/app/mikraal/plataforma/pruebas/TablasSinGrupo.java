package app.mikraal.plataforma.pruebas;

import java.io.InputStream;
import java.util.List;
import java.util.Map;
import org.yaml.snakeyaml.Yaml;

/** Lista revisada de tablas sin {@code tenant_id}: {@code backend/tablas-sin-grupo.yaml}. */
public final class TablasSinGrupo {

    /** Cómo se protege la tabla. */
    public enum Rls { NINGUNA, CUENTA }

    public record Entrada(String tabla, String motivo, Rls rls) {

        public boolean aplica(String esquema, String tabla) {
            String[] partes = this.tabla.split("\\.");
            return (partes[0].equals("*") || partes[0].equals(esquema)) && partes[1].equals(tabla);
        }
    }

    private TablasSinGrupo() {
    }

    @SuppressWarnings("unchecked")
    public static List<Entrada> leer() {
        try (InputStream in = TablasSinGrupo.class.getClassLoader().getResourceAsStream("tablas-sin-grupo.yaml")) {
            List<Map<String, Object>> filas = new Yaml().load(in);
            return filas.stream().map(f -> {
                Object motivo = f.get("motivo");
                if (motivo == null || motivo.toString().isBlank()) {
                    throw new IllegalStateException("Tabla sin grupo sin motivo: " + f.get("tabla"));
                }
                return new Entrada((String) f.get("tabla"), motivo.toString(),
                        Rls.valueOf(String.valueOf(f.getOrDefault("rls", "ninguna")).toUpperCase()));
            }).toList();
        } catch (java.io.IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }

    public static java.util.Optional<Entrada> buscar(List<Entrada> lista, String esquema, String tabla) {
        return lista.stream().filter(e -> e.aplica(esquema, tabla)).findFirst();
    }
}
