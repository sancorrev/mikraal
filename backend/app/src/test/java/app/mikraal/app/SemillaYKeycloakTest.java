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

    /** Usuarios que son personas (sin las cuentas de servicio de los clientes). */
    static java.util.List<JsonNode> personas() throws Exception {
        java.util.List<JsonNode> r = new java.util.ArrayList<>();
        realm().get("users").forEach(u -> {
            if (!u.has("serviceAccountClientId")) {
                r.add(u);
            }
        });
        return r;
    }

    static JsonNode realm() throws Exception {
        return JsonMapper.builder().build().readTree(Files.readString(RAIZ.resolve("infra/local/keycloak/mikraal-realm.json")));
    }

    @Test
    void cada_cuenta_de_la_semilla_es_un_usuario_del_realm_con_el_mismo_id_y_correo() throws Exception {
        Set<String> semilla = cuentasDeLaSemilla().stream()
                .map(c -> c.get("idp_sujeto") + " " + c.get("correo")).collect(Collectors.toCollection(TreeSet::new));
        Set<String> realm = new TreeSet<>();
        personas().forEach(u -> realm.add(u.get("id").asString() + " " + u.get("email").asString()));
        assertThat(realm).isEqualTo(semilla);
    }

    @Test
    void las_cuentas_con_segundo_paso_tienen_otp_y_las_demas_no() throws Exception {
        Map<String, Boolean> segundoPaso = cuentasDeLaSemilla().stream()
                .collect(Collectors.toMap(c -> (String) c.get("correo"), c -> (Boolean) c.get("segundo_paso")));
        personas().forEach(u -> {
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
        personas().forEach(u -> u.get("credentials").forEach(c -> {
            String valor = c.has("value") ? c.get("value").asString() : c.get("secretData").asString();
            assertThat(valor).as("credencial de " + u.get("email").asString()).contains("${SEMILLA_");
        }));
        String semilla = Files.readString(RAIZ.resolve("infra/local/semilla/semilla.yaml"));
        correo.matcher(semilla).results().forEach(m -> assertThat(m.group(1)).isEqualTo("example.com"));
    }

    @Test
    void el_proveedor_local_limita_intentos_exige_verificar_el_correo_y_el_backend_solo_gestiona_usuarios() throws Exception {
        JsonNode r = realm();
        // Límite de intentos al entrar (paquete 02).
        assertThat(r.get("bruteForceProtected").asBoolean()).isTrue();
        assertThat(r.get("failureFactor").asInt()).isBetween(1, 10);
        assertThat(r.get("verifyEmail").asBoolean()).isTrue();
        // El token dice si se entró con segundo paso (amr), en los clientes con los que entran las personas.
        for (JsonNode c : r.get("clients")) {
            String id = c.get("clientId").asString();
            if (id.equals("mikraal-app") || id.equals("bruno")) {
                boolean amr = false;
                for (JsonNode m : c.get("protocolMappers")) {
                    amr |= m.get("protocolMapper").asString().equals("oidc-amr-mapper");
                }
                assertThat(amr).as(id).isTrue();
            }
            if (id.equals("mikraal-backend")) {
                assertThat(c.get("secret").asString()).isEqualTo("${KEYCLOAK_BACKEND_SECRETO}");
                assertThat(c.get("directAccessGrantsEnabled").asBoolean()).isFalse();
                assertThat(c.get("standardFlowEnabled").asBoolean()).isFalse();
                // Sin este ámbito el token no lleva la audiencia de la API de administración y cerrar sesiones da 401.
                assertThat(c.get("defaultClientScopes").toString()).contains("\"kc-admin-api\"");
            }
        }
        // El mapper amr solo emite lo que declaran los autenticadores: contraseña «pwd» y OTP «otp», en los dos flujos.
        java.util.Map<String, String> referencias = new java.util.HashMap<>();
        for (JsonNode cfg : r.get("authenticatorConfig")) {
            referencias.put(cfg.get("alias").asString(), cfg.get("config").get("default.reference.value").asString());
        }
        java.util.Map<String, JsonNode> flujos = new java.util.HashMap<>();
        for (JsonNode f : r.get("authenticationFlows")) flujos.put(f.get("alias").asString(), f);
        for (String flujo : java.util.List.of(r.get("browserFlow").asString(), r.get("directGrantFlow").asString())) {
            java.util.Set<String> emitidos = new java.util.HashSet<>();
            java.util.Deque<JsonNode> pendientes = new java.util.ArrayDeque<>(java.util.List.of(flujos.get(flujo)));
            while (!pendientes.isEmpty()) {
                for (JsonNode e : pendientes.pop().get("authenticationExecutions")) {
                    if (e.get("authenticatorFlow").asBoolean()) pendientes.push(flujos.get(e.get("flowAlias").asString()));
                    else if (e.has("authenticatorConfig")) emitidos.add(referencias.get(e.get("authenticatorConfig").asString()));
                }
            }
            assertThat(emitidos).as(flujo).containsExactlyInAnyOrder("pwd", "otp");
        }
        for (JsonNode u : r.get("users")) {
            if (u.has("serviceAccountClientId")) {
                assertThat(u.get("clientRoles").toString()).isEqualTo("{\"realm-management\":[\"manage-users\"]}");
                assertThat(u.has("realmRoles")).isFalse();
            }
        }
    }
}
