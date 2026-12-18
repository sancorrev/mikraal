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
 * Los códigos de error son estables y están todos en contratos/errores.yaml, que es la fuente para las apps. Un
 * código nuevo en el backend sin entrada en el catálogo, o con otro estado HTTP, rompe el build; y el catálogo
 * no tiene códigos que el backend no use (salvo los marcados como retirados).
 */
class CodigosDeErrorTest {

    static final Path RAIZ = Path.of(System.getProperty("mikraal.raiz"));
    // super("codigo", 409) | new ErrorDeNegocio("codigo", 409 | Problemas.de(..., "codigo") | case 401 -> "codigo"
    static final Pattern CON_ESTADO = Pattern.compile("(?:super|new\\s+ErrorDeNegocio)\\(\\s*\"([a-z0-9-]+)\"\\s*,\\s*(\\d{3})");
    static final Pattern DE_ESTADO = Pattern.compile("case\\s+(\\d{3})\\s*->\\s*\"([a-z0-9-]+)\"");
    static final Pattern DEFECTO = Pattern.compile("CODIGO_[A-Z_]+\\s*=\\s*\"([a-z0-9-]+)\"");

    @SuppressWarnings("unchecked")
    static Map<String, Map<String, Object>> catalogo() throws Exception {
        Map<String, Object> y = new Yaml().load(Files.readString(RAIZ.resolve("contratos/errores.yaml")));
        return (Map<String, Map<String, Object>>) y.get("codigos");
    }

    /** codigo -> estado (o -1 si el estado no se ve en el código fuente). */
    static Map<String, Integer> usadosEnElBackend() throws Exception {
        Map<String, Integer> r = new TreeMap<>();
        try (Stream<Path> fuentes = Files.walk(RAIZ.resolve("backend"))) {
            for (Path f : fuentes.filter(p -> p.toString().endsWith(".java") && p.toString().contains("/src/main/")).toList()) {
                String texto = Files.readString(f);
                Matcher m = CON_ESTADO.matcher(texto);
                while (m.find()) {
                    r.put(m.group(1), Integer.parseInt(m.group(2)));
                }
                m = DE_ESTADO.matcher(texto);
                while (m.find()) {
                    r.put(m.group(2), Integer.parseInt(m.group(1)));
                }
                m = DEFECTO.matcher(texto);
                while (m.find()) {
                    r.putIfAbsent(m.group(1), -1);
                }
            }
        }
        return r;
    }

    @Test
    void cada_codigo_del_backend_esta_en_el_catalogo_con_su_estado() throws Exception {
        Map<String, Map<String, Object>> catalogo = catalogo();
        usadosEnElBackend().forEach((codigo, estado) -> {
            assertThat(catalogo).as("falta «%s» en contratos/errores.yaml", codigo).containsKey(codigo);
            if (estado > 0) {
                assertThat(catalogo.get(codigo).get("estado")).as("estado de %s", codigo).isEqualTo(estado);
            }
        });
    }

    @Test
    void el_catalogo_no_tiene_codigos_que_nadie_use() throws Exception {
        Map<String, Integer> usados = usadosEnElBackend();
        catalogo().forEach((codigo, c) -> {
            if (!c.containsKey("retirado")) {
                assertThat(usados).as("«%s» está en el catálogo y el backend no lo usa", codigo).containsKey(codigo);
            }
        });
    }

    @Test
    void la_busqueda_encuentra_los_codigos_conocidos() throws Exception {
        // Control positivo: si el patrón dejara de encontrar códigos, las dos pruebas de arriba pasarían en vacío.
        assertThat(usadosEnElBackend()).containsKeys("sin-permiso", "sin-grupo-activo", "no-autenticado",
                "error-interno", "version-no-admitida", "version-app-requerida");
    }
}
