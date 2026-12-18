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
                try (InputStream in = r.getInputStream()) {
                    esquemas.put(nombre.substring(0, nombre.length() - ".json".length()), ValidadorDeEsquema.de(in));
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public Set<String> tipos() {
        return Set.copyOf(esquemas.keySet());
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
