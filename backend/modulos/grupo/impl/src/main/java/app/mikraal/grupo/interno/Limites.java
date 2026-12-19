package app.mikraal.grupo.interno;

import app.mikraal.plataforma.errores.ErrorDeNegocio;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Paquete 04. Límite de consultas por cuenta en memoria (buscador y enlaces, S44): ventana deslizante. Con un solo
 * proceso basta; con varios, cada uno cuenta las suyas, lo que como mucho multiplica el límite.
 */
class Limites {

    private final Clock reloj;
    private final Map<String, Deque<Instant>> uso = new ConcurrentHashMap<>();

    Limites(Clock reloj) {
        this.reloj = reloj;
    }

    void comprobar(String clave, int maximo, Duration ventana) {
        Instant ahora = reloj.instant();
        Deque<Instant> d = uso.computeIfAbsent(clave, k -> new ArrayDeque<>());
        synchronized (d) {
            while (!d.isEmpty() && d.peekFirst().isBefore(ahora.minus(ventana))) {
                d.pollFirst();
            }
            if (d.size() >= maximo) {
                throw new ErrorDeNegocio("demasiados-intentos", 429);
            }
            d.addLast(ahora);
        }
    }
}
