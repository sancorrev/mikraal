package app.mikraal.platform.errors;

import java.util.Map;
import java.util.Set;

/**
 * Error with a stable {@code code} carried in the {@code problem+json}. The client writes the text in the
 * person's language. Details never carry personal data.
 */
public class BusinessError extends RuntimeException {

    /** Members of every problem: a detail with one of these names would overwrite it. */
    static final Set<String> RESERVED = Set.of("type", "title", "status", "detail", "instance", "code", "id");

    private final String code;
    private final int status;
    private final Map<String, Object> details;

    public BusinessError(String code, int status) {
        this(code, status, Map.of());
    }

    public BusinessError(String code, int status, Map<String, Object> details) {
        super(code, null, false, false);
        if (details.keySet().stream().anyMatch(RESERVED::contains)) {
            throw new IllegalArgumentException("Problem detail with a reserved name: " + details.keySet());
        }
        this.code = code;
        this.status = status;
        this.details = Map.copyOf(details);
    }

    public String code() {
        return code;
    }

    public int status() {
        return status;
    }

    public Map<String, Object> details() {
        return details;
    }
}
