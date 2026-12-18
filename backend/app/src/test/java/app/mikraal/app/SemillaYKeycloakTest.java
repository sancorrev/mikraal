package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * La semilla y el realm del Keycloak local deben describir las mismas cuentas; si se desalinean, Bruno obtiene
 * tokens de cuentas que el backend no conoce. Y todo es sintético: correos @example.com y contraseñas por variable.
 */
class SemillaYKeycloakTest {

    static final Path RAIZ = Path.of(System.getProperty("mikraal.raiz"));

    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> cuentasDeLaSemilla() throws Exception {
        Map<String, Object> semilla = new Yaml().load(Files.readString(RAIZ.resolve("infra/local/semilla/semilla.yaml")));
        return (List<Map<String, Object>>) semilla.get("cuentas");
    }

    static JsonNode realm() throws Exception {
        return JsonMapper.builder().build().readTree(Files.readString(RAIZ.resolve("infra/local/keycloak/mikraal-realm.json")));
    }

    @Test
    void cada_cuenta_de_la_semilla_es_un_usuario_del_realm_con_el_mismo_id_y_correo() throws Exception {
        Set<String> semilla = cuentasDeLaSemilla().stream()
                .map(c -> c.get("idp_sujeto") + " " + c.get("correo")).collect(Collectors.toCollection(TreeSet::new));
        Set<String> realm = new TreeSet<>();
        realm().get("users").forEach(u -> realm.add(u.get("id").asString() + " " + u.get("email").asString()));
        assertThat(realm).isEqualTo(semilla);
    }

    @Test
    void las_cuentas_con_segundo_paso_tienen_otp_y_las_demas_no() throws Exception {
        Map<String, Boolean> segundoPaso = cuentasDeLaSemilla().stream()
                .collect(Collectors.toMap(c -> (String) c.get("correo"), c -> (Boolean) c.get("segundo_paso")));
        realm().get("users").forEach(u -> {
            boolean otp = false;
            for (JsonNode c : u.get("credentials")) {
                otp |= c.get("type").asString().equals("otp");
            }
            assertThat(otp).as(u.get("email").asString()).isEqualTo(segundoPaso.get(u.get("email").asString()));
        });
    }

    @Test
    void solo_correos_de_ejemplo_y_ningun_secreto_escrito_en_el_realm() throws Exception {
        String texto = Files.readString(RAIZ.resolve("infra/local/keycloak/mikraal-realm.json"));
        Pattern correo = Pattern.compile("[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+)");
        correo.matcher(texto).results().forEach(m -> assertThat(m.group(1)).isEqualTo("example.com"));
        realm().get("users").forEach(u -> u.get("credentials").forEach(c -> {
            String valor = c.has("value") ? c.get("value").asString() : c.get("secretData").asString();
            assertThat(valor).as("credencial de " + u.get("email").asString()).contains("${SEMILLA_");
        }));
        String semilla = Files.readString(RAIZ.resolve("infra/local/semilla/semilla.yaml"));
        correo.matcher(semilla).results().forEach(m -> assertThat(m.group(1)).isEqualTo("example.com"));
    }
}
