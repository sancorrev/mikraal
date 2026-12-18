package app.mikraal.plataforma.outbox;

import java.util.Objects;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Evento que publica un módulo. El tipo lleva módulo, nombre y versión: {@code acceso.cuenta-creada.v1}.
 * Los datos se validan contra {@code contratos/eventos/<tipo>.json} y nunca llevan datos de salud.
 *
 * @param id    identificador del evento (UUIDv7)
 * @param tipo  tipo versionado
 * @param datos cuerpo del evento, serializable a JSON
 */
public record Evento(UUID id, String tipo, Object datos) {

    private static final Pattern TIPO = Pattern.compile("^([a-z]+)\\.([a-z0-9-]+)\\.v([1-9][0-9]*)$");

    public Evento {
        Objects.requireNonNull(id);
        Objects.requireNonNull(datos);
        if (tipo == null || !TIPO.matcher(tipo).matches()) {
            throw new IllegalArgumentException("Tipo de evento no válido: " + tipo);
        }
    }

    public static Evento nuevo(String tipo, Object datos) {
        return new Evento(app.mikraal.plataforma.id.Ids.nuevo(), tipo, datos);
    }

    public int version() {
        Matcher m = TIPO.matcher(tipo);
        if (!m.matches()) {
            throw new IllegalStateException();
        }
        return Integer.parseInt(m.group(3));
    }

    public String moduloOrigen() {
        return tipo.substring(0, tipo.indexOf('.'));
    }
}
