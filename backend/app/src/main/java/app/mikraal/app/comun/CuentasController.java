package app.mikraal.app.comun;

import app.mikraal.acceso.api.Condiciones;
import app.mikraal.acceso.api.Cuentas;
import app.mikraal.acceso.api.Sesiones;
import app.mikraal.app.seguridad.SegundoPaso;
import app.mikraal.grupo.api.Grupos;
import app.mikraal.plataforma.contexto.ContextoActual;
import app.mikraal.plataforma.errores.ErrorDeNegocio;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Cuenta, sesión y condiciones (paquete 02), comunes a la app y a la web. Solo compone: las reglas y los
 * permisos están en acceso y grupo. Contrato: contratos/openapi/acceso.yaml.
 */
@RestController
class CuentasController {

    record AltaDeCuenta(UUID id, Boolean mayorDeEdad, String versionCondiciones, String idioma) {
    }

    record CambioDeDatos(String nombre, String apellidos, String telefono, String idioma) {
    }

    record CambioDeContexto(UUID grupoId) {
    }

    private static final java.util.regex.Pattern TELEFONO = java.util.regex.Pattern.compile("^\\+?[0-9 ]{9,20}$");

    private final Cuentas cuentas;
    private final Sesiones sesiones;
    private final Condiciones condiciones;
    private final Grupos grupos;
    private final SegundoPaso segundoPaso;

    CuentasController(Cuentas cuentas, Sesiones sesiones, Condiciones condiciones, Grupos grupos, SegundoPaso segundoPaso) {
        this.cuentas = cuentas;
        this.sesiones = sesiones;
        this.condiciones = condiciones;
        this.grupos = grupos;
        this.segundoPaso = segundoPaso;
    }

    @GetMapping(path = "/v1/condiciones/vigentes", produces = "application/json")
    Condiciones.Vigentes condicionesVigentes() {
        return condiciones.vigentes();
    }

    @PostMapping(path = "/v1/cuentas", consumes = "application/json", produces = "application/json")
    ResponseEntity<Map<String, Object>> completarAlta(@AuthenticationPrincipal Jwt jwt, @RequestBody AltaDeCuenta alta) {
        if (alta == null || alta.id() == null || alta.mayorDeEdad() == null || alta.versionCondiciones() == null) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        // Correo y verificación salen del token validado, nunca del cuerpo.
        Cuentas.ResultadoAlta r = cuentas.completarAlta(jwt.getSubject(), new Cuentas.Alta(alta.id(),
                jwt.getClaimAsString("email"), Boolean.TRUE.equals(jwt.getClaimAsBoolean("email_verified")),
                alta.mayorDeEdad(), alta.versionCondiciones(), alta.idioma()));
        return ResponseEntity.status(r.creada() ? HttpStatus.CREATED : HttpStatus.OK).body(cuenta(r.cuenta()));
    }

    @GetMapping(path = "/v1/cuentas/yo", produces = "application/json")
    Map<String, Object> yo() {
        return cuenta(cuentas.yo());
    }

    @PatchMapping(path = "/v1/cuentas/yo", consumes = "application/json", produces = "application/json")
    Map<String, Object> cambiarMisDatos(@RequestBody CambioDeDatos cambio) {
        if (cambio == null || (cambio.nombre() == null && cambio.apellidos() == null && cambio.telefono() == null
                               && cambio.idioma() == null)
            || !longitud(cambio.nombre(), 80) || !longitud(cambio.apellidos(), 120)
            || (cambio.telefono() != null && !TELEFONO.matcher(cambio.telefono()).matches())) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        return cuenta(cuentas.cambiarMisDatos(new Cuentas.CambioDeDatos(cambio.nombre(), cambio.apellidos(),
                cambio.telefono(), cambio.idioma())));
    }

    private static boolean longitud(String s, int max) {
        return s == null || (!s.isBlank() && s.strip().length() <= max);
    }

    @GetMapping(path = "/v1/cuentas/yo/contextos", produces = "application/json")
    Map<String, Object> contextos(@AuthenticationPrincipal Jwt jwt) {
        cuentas.yo();
        List<Map<String, Object>> lista = cuentas.misVinculos().stream()
                .map(v -> grupos.resumenDeVinculo(v.tenantId(), v.personaId()))
                .collect(java.util.stream.Collectors.toMap(Grupos.ResumenDeVinculo::grupoId, r -> r,
                        (a, b) -> new Grupos.ResumenDeVinculo(a.grupoId(), a.grupoNombre(), a.familia() || b.familia(),
                                a.kraal() || b.kraal()), LinkedHashMap::new))
                .values().stream()
                .map(r -> Map.<String, Object>of("grupoId", r.grupoId(), "grupoNombre", r.grupoNombre(),
                        "familia", r.familia(), "kraal", r.kraal()))
                .toList();
        Map<String, Object> respuesta = new LinkedHashMap<>();
        ContextoActual.tenantId().ifPresent(t -> respuesta.put("grupoActivoId", t));
        respuesta.put("segundoPasoActivo", segundoPaso.activo(jwt));
        respuesta.put("contextos", lista);
        return respuesta;
    }

    @PutMapping(path = "/v1/sesion/contexto", consumes = "application/json", produces = "application/json")
    Map<String, Object> fijarGrupo(@AuthenticationPrincipal Jwt jwt, @RequestBody CambioDeContexto cambio) {
        if (cambio == null || cambio.grupoId() == null) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        UUID cuenta = cuentas.yo().id();
        sesiones.fijarGrupo(cuenta, jwt.getClaimAsString("sid"), cambio.grupoId());
        // La respuesta ya refleja el grupo recién fijado.
        return ContextoActual.con(app.mikraal.plataforma.contexto.Contexto.deCuenta(cuenta, cambio.grupoId()),
                () -> contextos(jwt));
    }

    @DeleteMapping("/v1/cuentas/yo/sesiones")
    ResponseEntity<Void> cerrarTodas() {
        cuentas.cerrarTodasMisSesiones();
        return ResponseEntity.noContent().build();
    }

    private static Map<String, Object> cuenta(Cuentas.Vista c) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", c.id());
        r.put("correo", c.correo());
        if (c.nombre() != null) {
            r.put("nombre", c.nombre());
        }
        if (c.apellidos() != null) {
            r.put("apellidos", c.apellidos());
        }
        if (c.telefono() != null) {
            r.put("telefono", c.telefono());
        }
        r.put("idioma", c.idioma());
        r.put("datosCompletos", c.nombre() != null && c.apellidos() != null);
        r.put("condiciones", Map.of("version", c.condicionesVersion(), "aceptadasEn", c.condicionesAceptadasEn().toString()));
        r.put("version", c.version());
        return r;
    }
}
