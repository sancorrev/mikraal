package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.pruebas.PruebaDeIntegracion;
import java.io.InputStream;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import org.yaml.snakeyaml.Yaml;

/**
 * Los contratos son la fuente: cada operación de contratos/openapi está implementada y no hay rutas sin
 * contrato. Y familia.yaml no contiene nada del kraal.
 */
class ContratosTest extends PruebaDeIntegracion {

    static final Set<String> METODOS = Set.of("get", "put", "post", "delete", "patch");

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    RequestMappingHandlerMapping rutas;

    @SuppressWarnings("unchecked")
    static Map<String, Object> yaml(Resource r) throws Exception {
        try (InputStream in = r.getInputStream()) {
            return new Yaml().load(in);
        }
    }

    @SuppressWarnings("unchecked")
    static Set<String> operaciones(String patron) throws Exception {
        Set<String> r = new TreeSet<>();
        for (Resource f : new PathMatchingResourcePatternResolver().getResources(patron)) {
            Map<String, Object> paths = (Map<String, Object>) yaml(f).getOrDefault("paths", Map.of());
            paths.forEach((ruta, item) -> ((Map<String, Object>) item).keySet().stream()
                    .filter(METODOS::contains).forEach(m -> r.add(m.toUpperCase() + " " + ruta)));
        }
        return r;
    }

    @Test
    void cada_operacion_del_contrato_esta_implementada_y_no_hay_rutas_sin_contrato() throws Exception {
        Set<String> contrato = operaciones("classpath:contratos/openapi/*.yaml");
        Set<String> implementadas = new TreeSet<>();
        rutas.getHandlerMethods().forEach((info, metodo) -> {
            String paquete = metodo.getBeanType().getPackageName();
            if (paquete.startsWith("app.mikraal.app.pruebas") || paquete.startsWith("app.mikraal.app.errores")) {
                return;
            }
            for (String patron : info.getPatternValues()) {
                info.getMethodsCondition().getMethods().forEach(m -> implementadas.add(m.name() + " " + patron));
            }
        });
        assertThat(implementadas).isEqualTo(contrato);
    }

    @Test
    @SuppressWarnings("unchecked")
    void familia_yaml_no_tiene_ninguna_ruta_ni_tipo_del_kraal() throws Exception {
        PathMatchingResourcePatternResolver r = new PathMatchingResourcePatternResolver();
        Map<String, Object> familia = yaml(r.getResource("classpath:contratos/generado/familia.yaml"));
        Map<String, Object> paths = (Map<String, Object>) familia.get("paths");
        assertThat(paths).isNotEmpty();
        assertThat(paths.keySet()).noneMatch(p -> p.startsWith("/v1/kraal")).noneMatch(p -> p.startsWith("/v1/dev"));
        Map<String, Object> tipos = (Map<String, Object>) ((Map<String, Object>) familia.get("components"))
                .getOrDefault("schemas", Map.of());
        tipos.forEach((nombre, t) -> assertThat(((Map<String, Object>) t).get("x-publico")).as(nombre).isIn("familia", "comun"));

        Map<String, Object> kraal = yaml(r.getResource("classpath:contratos/generado/kraal.yaml"));
        assertThat(((Map<String, Object>) kraal.get("paths")).keySet()).noneMatch(p -> p.startsWith("/v1/familia"));
        List<String> comunes = List.of("/salud");
        assertThat(paths.keySet()).containsAll(comunes);
    }
}
