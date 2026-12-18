package app.mikraal.plataforma.semilla;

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
 * Datos sintéticos de {@code infra/local/semilla/semilla.yaml}. Todo inventado, con correos @example.com.
 * Cada módulo carga lo suyo con su {@link Sembrador}.
 */
public final class Semilla {

    private final Map<String, Object> raiz;

    private Semilla(Map<String, Object> raiz) {
        this.raiz = raiz;
    }

    public static Semilla desdeClasspath() {
        try (InputStream in = Semilla.class.getClassLoader().getResourceAsStream("semilla/semilla.yaml")) {
            if (in == null) {
                throw new IllegalStateException("No está semilla/semilla.yaml en el classpath");
            }
            return desde(in);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @SuppressWarnings("unchecked")
    public static Semilla desde(InputStream in) {
        // Las fechas se leen como texto: el constructor seguro no crea tipos de Java arbitrarios.
        Yaml yaml = new Yaml(new SafeConstructor(new LoaderOptions()));
        Object leido = yaml.load(in);
        return new Semilla((Map<String, Object>) leido);
    }

    public List<Nodo> lista(String clave) {
        return new Nodo(raiz).lista(clave);
    }

    /** Un mapa del YAML con lectura tipada. */
    public record Nodo(Map<String, Object> datos) {

        public String texto(String clave) {
            Object v = datos.get(clave);
            if (v == null) {
                throw new IllegalStateException("Falta «" + clave + "» en la semilla: " + datos.keySet());
            }
            return v.toString();
        }

        public String textoO(String clave, String porDefecto) {
            Object v = datos.get(clave);
            return v == null ? porDefecto : v.toString();
        }

        public UUID id(String clave) {
            return UUID.fromString(texto(clave));
        }

        public int entero(String clave) {
            return Integer.parseInt(texto(clave));
        }

        public LocalDate fecha(String clave) {
            Object v = datos.get(clave);
            if (v instanceof java.util.Date d) {
                return d.toInstant().atZone(java.time.ZoneOffset.UTC).toLocalDate();
            }
            return LocalDate.parse(texto(clave));
        }

        public boolean tiene(String clave) {
            return datos.containsKey(clave);
        }

        @SuppressWarnings("unchecked")
        public List<Nodo> lista(String clave) {
            Object v = datos.get(clave);
            if (v == null) {
                return List.of();
            }
            return ((List<Map<String, Object>>) v).stream().map(Nodo::new).toList();
        }

        @SuppressWarnings("unchecked")
        public List<String> textos(String clave) {
            Object v = datos.get(clave);
            return v == null ? List.of() : ((List<Object>) v).stream().map(Object::toString).toList();
        }
    }
}
