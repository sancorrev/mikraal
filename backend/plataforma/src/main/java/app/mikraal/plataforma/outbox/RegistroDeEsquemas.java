package app.mikraal.plataforma.outbox;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import tools.jackson.databind.JsonNode;

/**
 * Esquemas JSON de los eventos, uno por tipo y versión: {@code contratos/eventos/<tipo>.json}, empaquetados en
 * {@code classpath:eventos/}. Publicar un evento sin esquema, o que no lo cumple, falla.
 */
public class RegistroDeEsquemas {

    private final Map<String, ValidadorDeEsquema> esquemas = new HashMap<>();
    private final Set<String> deCuenta = new java.util.HashSet<>();

    public RegistroDeEsquemas() {
        this("classpath*:eventos/*.json");
    }

    public RegistroDeEsquemas(String patron) {
        try {
            for (Resource r : new PathMatchingResourcePatternResolver().getResources(patron)) {
                String nombre = r.getFilename();
                if (nombre == null) {
                    continue;
                }
                String tipo = nombre.substring(0, nombre.length() - ".json".length());
                byte[] bytes;
                try (InputStream in = r.getInputStream()) {
                    bytes = in.readAllBytes();
                }
                esquemas.put(tipo, ValidadorDeEsquema.de(new java.io.ByteArrayInputStream(bytes)));
                if ("cuenta".equals(tools.jackson.databind.json.JsonMapper.builder().build().readTree(bytes)
                        .path("x-ambito").asString(""))) {
                    deCuenta.add(tipo);
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public Set<String> tipos() {
        return Set.copyOf(esquemas.keySet());
    }

    /** Si el tipo es un evento de cuenta ({@code "x-ambito": "cuenta"} en su esquema), sin grupo. */
    public boolean esDeCuenta(String tipo) {
        return deCuenta.contains(tipo);
    }

    public void validar(String tipo, JsonNode datos) {
        ValidadorDeEsquema v = esquemas.get(tipo);
        if (v == null) {
            throw new IllegalArgumentException("No hay esquema para el evento " + tipo + " en contratos/eventos");
        }
        List<String> errores = v.validar(datos);
        if (!errores.isEmpty()) {
            // Solo las rutas de los campos, nunca sus valores.
            throw new IllegalArgumentException("El evento " + tipo + " no cumple su esquema: " + errores);
        }
    }
}
