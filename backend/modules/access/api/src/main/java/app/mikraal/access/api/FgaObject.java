package app.mikraal.access.api;

import java.util.Objects;
import java.util.UUID;

/** Object of the permission model: type and the same UUID as in the backend. */
public record FgaObject(String type, UUID id) {

    public FgaObject {
        Objects.requireNonNull(type);
        Objects.requireNonNull(id);
    }

    public static FgaObject group(UUID id) {
        return new FgaObject("group", id);
    }

    public static FgaObject section(UUID id) {
        return new FgaObject("section", id);
    }

    public static FgaObject member(UUID personId) {
        return new FgaObject("member", personId);
    }

    public static FgaObject application(UUID id) {
        return new FgaObject("application", id);
    }

    public static FgaObject account(UUID id) {
        return new FgaObject("account", id);
    }

    @Override
    public String toString() {
        return type + ":" + id;
    }
}
