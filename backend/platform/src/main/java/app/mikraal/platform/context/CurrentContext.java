package app.mikraal.platform.context;

import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;

/** Context of the current thread. Set by the session filter or the event dispatcher, and restored on exit. */
public final class CurrentContext {

    private static final ThreadLocal<Context> CURRENT = new ThreadLocal<>();

    private CurrentContext() {
    }

    public static Optional<Context> get() {
        return Optional.ofNullable(CURRENT.get());
    }

    public static Optional<UUID> tenantId() {
        return get().flatMap(Context::tenant);
    }

    public static Optional<UUID> accountId() {
        return get().flatMap(Context::account);
    }

    /** Active group, or an error if there is none. */
    public static UUID tenantRequired() {
        return tenantId().orElseThrow(NoActiveGroup::new);
    }

    public static <T> T with(Context context, Supplier<T> action) {
        Context previous = CURRENT.get();
        CURRENT.set(context);
        try {
            return action.get();
        } finally {
            if (previous == null) {
                CURRENT.remove();
            } else {
                CURRENT.set(previous);
            }
        }
    }

    public static void with(Context context, Runnable action) {
        with(context, () -> {
            action.run();
            return null;
        });
    }
}
