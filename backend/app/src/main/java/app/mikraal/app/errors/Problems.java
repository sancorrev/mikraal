package app.mikraal.app.errors;

import java.net.URI;
import java.util.Map;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;

/**
 * Error responses in {@code application/problem+json} with a stable {@code code}. The client writes the text
 * in the person's language: here there is only a technical title, with no data and no traces.
 */
public final class Problems {

    /** Server failure: it comes with an id to find it in the log and nothing else. */
    public static final String INTERNAL_ERROR_CODE = "internal-error";

    private Problems() {
    }

    public static ProblemDetail of(HttpStatusCode status, String code) {
        ProblemDetail p = ProblemDetail.forStatus(status);
        p.setType(URI.create("https://mikraal.app/errors/" + code));
        p.setTitle(code);
        p.setDetail(null);
        p.setProperty("code", code);
        return p;
    }

    public static ProblemDetail of(HttpStatusCode status, String code, Map<String, Object> details) {
        ProblemDetail p = of(status, code);
        details.forEach(p::setProperty);
        return p;
    }

    /** Default code for an HTTP status without a business error. */
    public static String httpStatus(int status) {
        return switch (status) {
            case 400 -> "invalid-request";
            case 401 -> "unauthenticated";
            case 403 -> "forbidden";
            case 404 -> "not-found";
            case 405 -> "method-not-allowed";
            case 406 -> "not-acceptable";
            case 409 -> "conflict";
            case 413 -> "payload-too-large";
            case 415 -> "unsupported-media-type";
            case 429 -> "too-many-requests";
            case 503 -> "unavailable";
            default -> status >= 500 ? INTERNAL_ERROR_CODE : "invalid-request";
        };
    }
}
