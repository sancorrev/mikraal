package app.mikraal.grupo.interno;

import app.mikraal.plataforma.errores.ErrorDeNegocio;
import java.util.Map;
import java.util.Set;

/**
 * Paquete 04. Estados de una solicitud de inscripción y sus transiciones. Cualquier otra se rechaza en el servidor.
 * <pre>
 * borrador → enviada → admitida
 *    └→ en_espera (al enviar sin sección que cubra la edad)
 * enviada → en_espera | rechazada | retirada
 * en_espera → admitida | rechazada | retirada
 * </pre>
 * {@code admitida}, {@code rechazada} y {@code retirada} son finales.
 */
final class MaquinaDeInscripcion {

    static final Map<String, Set<String>> TRANSICIONES = Map.of(
            "borrador", Set.of("enviada", "en_espera"),
            "enviada", Set.of("en_espera", "admitida", "rechazada", "retirada"),
            "en_espera", Set.of("admitida", "rechazada", "retirada"),
            "admitida", Set.of(),
            "rechazada", Set.of(),
            "retirada", Set.of());

    static final Set<String> FINALES = Set.of("admitida", "rechazada", "retirada");

    private MaquinaDeInscripcion() {
    }

    static boolean permitida(String de, String a) {
        return TRANSICIONES.getOrDefault(de, Set.of()).contains(a);
    }

    static void comprobar(String de, String a) {
        if (!permitida(de, a)) {
            throw new ErrorDeNegocio("transicion-no-permitida", 409, Map.of("estado", de));
        }
    }
}
