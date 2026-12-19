package app.mikraal.platform.errors;

import java.util.Map;

/**
 * Error with a stable {@code code} carried in the {@code problem+json}. The client writes the text in the
 * person's language. Details never carry personal data.
 */
public class BusinessError extends RuntimeException {

    private final String code;
    private final int status;
    private final Map<String, Object> details;

    public BusinessError(String code, int status) {
        this(code, status, Map.of());
    }

    public BusinessError(String code, int status, Map<String, Object> details) {
        super(code, null, false, false);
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
