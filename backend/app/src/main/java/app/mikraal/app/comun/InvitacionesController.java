package app.mikraal.app.comun;

import app.mikraal.acceso.api.CorreoSinVerificar;
import app.mikraal.grupo.api.Invitaciones;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Paquete 03. Invitaciones de la cuenta, comunes a la app y a la web. El correo verificado sale del token validado
 * (claims {@code email} y {@code email_verified}), nunca del cuerpo. Las reglas están en el módulo grupo.
 */
@RestController
class InvitacionesController {

    record RespuestaAInvitacion(UUID invitacionId) {
    }

    private final Invitaciones invitaciones;

    InvitacionesController(Invitaciones invitaciones) {
        this.invitaciones = invitaciones;
    }

    @GetMapping(path = "/v1/invitaciones", produces = "application/json")
    Map<String, List<Invitaciones.Pendiente>> mias(@AuthenticationPrincipal Jwt jwt) {
        return Map.of("invitaciones", invitaciones.mias(correoVerificado(jwt)));
    }

    @PostMapping(path = "/v1/invitaciones/aceptar", consumes = "application/json", produces = "application/json")
    Invitaciones.Aceptada aceptar(@AuthenticationPrincipal Jwt jwt, @RequestBody RespuestaAInvitacion r) {
        return invitaciones.aceptar(id(r), correoVerificado(jwt));
    }

    @PostMapping(path = "/v1/invitaciones/rechazar", consumes = "application/json")
    ResponseEntity<Void> rechazar(@AuthenticationPrincipal Jwt jwt, @RequestBody RespuestaAInvitacion r) {
        invitaciones.rechazar(id(r), correoVerificado(jwt));
        return ResponseEntity.noContent().build();
    }

    private static UUID id(RespuestaAInvitacion r) {
        if (r == null || r.invitacionId() == null) {
            throw new app.mikraal.plataforma.errores.ErrorDeNegocio("peticion-no-valida", 400);
        }
        return r.invitacionId();
    }

    static String correoVerificado(Jwt jwt) {
        String correo = jwt == null ? null : jwt.getClaimAsString("email");
        if (correo == null || !Boolean.TRUE.equals(jwt.getClaimAsBoolean("email_verified"))) {
            throw new CorreoSinVerificar();
        }
        return correo;
    }
}
