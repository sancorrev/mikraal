package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.app.testing.IntegrationTest;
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
 * Contracts are the source: every operation in contracts/openapi is implemented and there are no routes without
 * a contract. And family.yaml contains nothing from the kraal.
 */
class ContractsTest extends IntegrationTest {

    static final Set<String> METHODS = Set.of("get", "put", "post", "delete", "patch");

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    RequestMappingHandlerMapping paths;

    @SuppressWarnings("unchecked")
    static Map<String, Object> yaml(Resource r) throws Exception {
        try (InputStream in = r.getInputStream()) {
            return new Yaml().load(in);
        }
    }

    @SuppressWarnings("unchecked")
    static Set<String> operations(String pattern) throws Exception {
        Set<String> r = new TreeSet<>();
        for (Resource f : new PathMatchingResourcePatternResolver().getResources(pattern)) {
            Map<String, Object> paths = (Map<String, Object>) yaml(f).getOrDefault("paths", Map.of());
            paths.forEach((path, item) -> ((Map<String, Object>) item).keySet().stream()
                    .filter(METHODS::contains).forEach(m -> r.add(m.toUpperCase() + " " + path)));
        }
        return r;
    }

    @Test
    void every_contract_operation_is_implemented_and_no_route_lacks_a_contract() throws Exception {
        Set<String> contract = operations("classpath:contracts/openapi/*.yaml");
        Set<String> implemented = new TreeSet<>();
        paths.getHandlerMethods().forEach((info, method) -> {
            String pkg = method.getBeanType().getPackageName();
            if (pkg.startsWith("app.mikraal.app.testing") || pkg.startsWith("app.mikraal.app.errors")) {
                return;
            }
            for (String pattern : info.getPatternValues()) {
                info.getMethodsCondition().getMethods().forEach(m -> implemented.add(m.name() + " " + pattern));
            }
        });
        assertThat(implemented).isEqualTo(contract);
    }

    @Test
    @SuppressWarnings("unchecked")
    void family_yaml_has_no_kraal_route_or_type() throws Exception {
        PathMatchingResourcePatternResolver r = new PathMatchingResourcePatternResolver();
        Map<String, Object> family = yaml(r.getResource("classpath:contracts/generated/family.yaml"));
        Map<String, Object> paths = (Map<String, Object>) family.get("paths");
        assertThat(paths).isNotEmpty();
        assertThat(paths.keySet()).noneMatch(p -> p.startsWith("/v1/kraal")).noneMatch(p -> p.startsWith("/v1/dev"));
        Map<String, Object> types = (Map<String, Object>) ((Map<String, Object>) family.get("components"))
                .getOrDefault("schemas", Map.of());
        types.forEach((name, t) -> assertThat(((Map<String, Object>) t).get("x-public")).as(name).isIn("family", "common"));

        Map<String, Object> kraal = yaml(r.getResource("classpath:contracts/generated/kraal.yaml"));
        assertThat(((Map<String, Object>) kraal.get("paths")).keySet()).noneMatch(p -> p.startsWith("/v1/family"));
        List<String> common = List.of("/health");
        assertThat(paths.keySet()).containsAll(common);
    }
}
