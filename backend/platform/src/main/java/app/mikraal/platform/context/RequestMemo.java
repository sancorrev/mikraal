package app.mikraal.platform.context;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.function.Supplier;

/**
 * What has already been read while answering one request, so that several modules asking the same do it once. It is not a
 * cache: it exists only between the start and the end of {@link #during}, in that thread, and nothing survives to the next
 * request, so a right withdrawn is noticed there. Only read-only requests that join many areas open one (the family home and
 * the kraal summary); anywhere else {@link #of} just reads.
 *
 * <p>What is remembered belongs to the {@link Context} it was read with: another account or another group inside the same
 * request never finds it. A read that fails is not remembered: each area that needs it tries, and fails, on its own.
 */
public final class RequestMemo {

    private record Key(Optional<Context> context, Object what) {
    }

    private static final ThreadLocal<Map<Key, Object>> CURRENT = new ThreadLocal<>();

    private RequestMemo() {
    }

    /** Remembers until the action ends. Always starts empty, also inside another one. */
    public static <T> T during(Supplier<T> action) {
        Map<Key, Object> previous = CURRENT.get();
        CURRENT.set(new HashMap<>());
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

    /**
     * The value read before with the same {@code what} and context, or else the one {@code read} gives now.
     *
     * @param what names the read and everything it depends on besides the context; unique across modules
     */
    @SuppressWarnings("unchecked")
    public static <T> T of(Object what, Supplier<T> read) {
        Map<Key, Object> known = CURRENT.get();
        if (known == null) {
            return read.get();
        }
        Key key = new Key(CurrentContext.get(), what);
        Object value = known.get(key);
        if (value == null) {
            value = read.get();
            if (value != null) {
                known.put(key, value);
            }
        }
        return (T) value;
    }
}
