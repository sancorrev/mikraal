package app.mikraal.app.errores;

import java.net.URI;
import java.util.Map;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;

/**
 * Respuestas de error en {@code application/problem+json} con un {@code codigo} estable. El texto lo pone el
 * cliente en el idioma de la persona: aquí solo hay un título técnico, sin datos ni trazas.
 */
public final class Problemas {

    /** Fallo del servidor: llega con un id para encontrarlo en el registro y nada más. */
    public static final String CODIGO_ERROR_INTERNO = "error-interno";

    private Problemas() {
    }

    public static ProblemDetail de(HttpStatusCode estado, String codigo) {
        ProblemDetail p = ProblemDetail.forStatus(estado);
        p.setType(URI.create("https://mikraal.app/errores/" + codigo));
        p.setTitle(codigo);
        p.setDetail(null);
        p.setProperty("codigo", codigo);
        return p;
    }

    public static ProblemDetail de(HttpStatusCode estado, String codigo, Map<String, Object> detalles) {
        ProblemDetail p = de(estado, codigo);
        detalles.forEach(p::setProperty);
        return p;
    }

    /** Código por defecto para un estado HTTP sin error de negocio. */
    public static String codigoDeEstado(int estado) {
        return switch (estado) {
            case 400 -> "peticion-no-valida";
            case 401 -> "no-autenticado";
            case 403 -> "sin-permiso";
            case 404 -> "no-encontrado";
            case 405 -> "metodo-no-permitido";
            case 406 -> "formato-no-aceptable";
            case 409 -> "conflicto";
            case 413 -> "demasiado-grande";
            case 415 -> "tipo-no-admitido";
            case 429 -> "demasiados-intentos";
            case 503 -> "no-disponible";
            default -> estado >= 500 ? CODIGO_ERROR_INTERNO : "peticion-no-valida";
        };
    }
}
