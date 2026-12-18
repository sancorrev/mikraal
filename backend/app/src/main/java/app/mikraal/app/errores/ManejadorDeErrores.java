package app.mikraal.app.errores;

import app.mikraal.plataforma.errores.ErrorDeNegocio;
import app.mikraal.plataforma.id.Ids;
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
 * Convierte cualquier error en {@code problem+json} con {@code codigo}. Un fallo inesperado devuelve
 * {@code error-interno} y un identificador para encontrarlo en el log; nunca el mensaje ni la traza.
 */
@RestControllerAdvice
class ManejadorDeErrores extends ResponseEntityExceptionHandler {

    private static final Logger LOG = LoggerFactory.getLogger(ManejadorDeErrores.class);

    @ExceptionHandler(ErrorDeNegocio.class)
    ResponseEntity<ProblemDetail> negocio(ErrorDeNegocio e) {
        HttpStatusCode estado = HttpStatusCode.valueOf(e.estado());
        return ResponseEntity.status(estado).body(Problemas.de(estado, e.codigo(), e.detalles()));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> inesperado(Exception e) {
        UUID id = Ids.nuevo();
        registrar(id, e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Problemas.de(HttpStatus.INTERNAL_SERVER_ERROR, Problemas.CODIGO_ERROR_INTERNO, Map.of("id", id.toString())));
    }

    /**
     * Solo el tipo y dónde ocurrió: el mensaje de una excepción puede llevar datos personales (por ejemplo, el
     * detalle de una restricción de PostgreSQL con el valor duplicado).
     */
    static void registrar(UUID id, Throwable e) {
        StackTraceElement donde = e.getStackTrace().length > 0 ? e.getStackTrace()[0] : null;
        Throwable causa = e.getCause();
        LOG.error("Error interno id={} tipo={} en={} causa={}", id, e.getClass().getName(), donde,
                causa == null ? null : causa.getClass().getName());
    }

    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
                                                             HttpStatusCode statusCode, WebRequest request) {
        ProblemDetail p = Problemas.de(statusCode, Problemas.codigoDeEstado(statusCode.value()));
        return ResponseEntity.status(statusCode).headers(headers).body(p);
    }
}
