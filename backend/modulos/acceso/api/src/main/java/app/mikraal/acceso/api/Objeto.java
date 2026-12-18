package app.mikraal.acceso.api;

import java.util.Objects;
import java.util.UUID;

/** Objeto del modelo de permisos: tipo y el mismo UUID que en el backend. */
public record Objeto(String tipo, UUID id) {

    public Objeto {
        Objects.requireNonNull(tipo);
        Objects.requireNonNull(id);
    }

    public static Objeto grupo(UUID id) {
        return new Objeto("grupo", id);
    }

    public static Objeto seccion(UUID id) {
        return new Objeto("seccion", id);
    }

    public static Objeto educando(UUID personaId) {
        return new Objeto("educando", personaId);
    }

    public static Objeto solicitud(UUID id) {
        return new Objeto("solicitud", id);
    }

    public static Objeto cuenta(UUID id) {
        return new Objeto("cuenta", id);
    }

    @Override
    public String toString() {
        return tipo + ":" + id;
    }
}
