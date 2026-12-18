package app.mikraal.plataforma.contexto;

import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;

/** Contexto del hilo actual. Lo fija el filtro de sesión o el repartidor de eventos, y se restaura al salir. */
public final class ContextoActual {

    private static final ThreadLocal<Contexto> ACTUAL = new ThreadLocal<>();

    private ContextoActual() {
    }

    public static Optional<Contexto> get() {
        return Optional.ofNullable(ACTUAL.get());
    }

    public static Optional<UUID> tenantId() {
        return get().flatMap(Contexto::tenant);
    }

    public static Optional<UUID> cuentaId() {
        return get().flatMap(Contexto::cuenta);
    }

    /** Grupo activo o error si no lo hay. */
    public static UUID tenantObligatorio() {
        return tenantId().orElseThrow(SinGrupoActivo::new);
    }

    public static <T> T con(Contexto contexto, Supplier<T> accion) {
        Contexto anterior = ACTUAL.get();
        ACTUAL.set(contexto);
        try {
            return accion.get();
        } finally {
            if (anterior == null) {
                ACTUAL.remove();
            } else {
                ACTUAL.set(anterior);
            }
        }
    }

    public static void con(Contexto contexto, Runnable accion) {
        con(contexto, () -> {
            accion.run();
            return null;
        });
    }
}
