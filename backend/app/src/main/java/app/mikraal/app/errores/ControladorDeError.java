package app.mikraal.app.errores;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.webmvc.error.ErrorController;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Sustituye la página de error de Spring Boot: los errores que ocurren fuera de los controladores (en filtros)
 * también salen en {@code problem+json}, sin traza.
 */
@RestController
class ControladorDeError implements ErrorController {

    @RequestMapping("/error")
    ResponseEntity<ProblemDetail> error(HttpServletRequest peticion) {
        Object estado = peticion.getAttribute(RequestDispatcher.ERROR_STATUS_CODE);
        int codigo = estado instanceof Integer i ? i : 500;
        Object excepcion = peticion.getAttribute(RequestDispatcher.ERROR_EXCEPTION);
        if (excepcion instanceof app.mikraal.plataforma.errores.ErrorDeNegocio e) {
            return ResponseEntity.status(e.estado()).contentType(MediaType.APPLICATION_PROBLEM_JSON)
                    .body(Problemas.de(HttpStatusCode.valueOf(e.estado()), e.codigo(), e.detalles()));
        }
        if (excepcion instanceof Throwable t && codigo >= 500) {
            java.util.UUID id = app.mikraal.plataforma.id.Ids.nuevo();
            ManejadorDeErrores.registrar(id, t);
        }
        return ResponseEntity.status(codigo).contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(Problemas.de(HttpStatusCode.valueOf(codigo), Problemas.codigoDeEstado(codigo)));
    }
}
