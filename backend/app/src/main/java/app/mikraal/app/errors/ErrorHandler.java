package app.mikraal.app.errors;

import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.id.Ids;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Turns any error into {@code problem+json} with a {@code code}. An unexpected failure returns
 * {@code internal-error} and an id to find it in the log; never the message or the stack trace.
 */
@RestControllerAdvice
class ErrorHandler extends ResponseEntityExceptionHandler {

    private static final Logger LOG = LoggerFactory.getLogger(ErrorHandler.class);

    @ExceptionHandler(BusinessError.class)
    ResponseEntity<ProblemDetail> business(BusinessError e) {
        HttpStatusCode status = HttpStatusCode.valueOf(e.status());
        return ResponseEntity.status(status).body(Problems.of(status, e.code(), e.details()));
    }

    /**
     * Client-generated ids: an id already used, also by another group that RLS hides, is a conflict and never a 500
     * nor a hint of what the other row is.
     */
    @ExceptionHandler(org.springframework.dao.DuplicateKeyException.class)
    ResponseEntity<ProblemDetail> duplicate(org.springframework.dao.DuplicateKeyException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Problems.of(HttpStatus.CONFLICT, "conflict", Map.of()));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> unexpected(Exception e) {
        UUID id = Ids.newId();
        register(id, e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Problems.of(HttpStatus.INTERNAL_SERVER_ERROR, Problems.INTERNAL_ERROR_CODE, Map.of("id", id.toString())));
    }

    /**
     * Only the type and where it happened: an exception message may carry personal data (for example, the
     * detail of a PostgreSQL constraint with the duplicated value).
     */
    static void register(UUID id, Throwable e) {
        StackTraceElement where = e.getStackTrace().length > 0 ? e.getStackTrace()[0] : null;
        Throwable cause = e.getCause();
        LOG.error("Internal error id={} type={} at={} cause={}", id, e.getClass().getName(), where,
                cause == null ? null : cause.getClass().getName());
    }

    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
                                                             HttpStatusCode statusCode, WebRequest request) {
        ProblemDetail p = Problems.of(statusCode, Problems.httpStatus(statusCode.value()));
        return ResponseEntity.status(statusCode).headers(headers).body(p);
    }
}
