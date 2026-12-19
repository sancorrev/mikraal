package app.mikraal.app.bff.kraal;

import app.mikraal.grupo.api.Censo;
import app.mikraal.grupo.api.Familias;
import app.mikraal.grupo.api.Invitaciones;
import app.mikraal.plataforma.errores.ErrorDeNegocio;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Paquete 03. Censo, ficha de educando, derechos de los tutores, alta manual e invitaciones para la web del kraal.
 * Solo adapta y compone; los permisos se comprueban en el módulo grupo. Tipos propios de la API del kraal.
 */
@RestController
class CensoController {

    record Seccion(UUID id, String nombre, String tipo) {
    }

    record EstadoDelTitular(String estadoApp, boolean confirmado) {
    }

    record TutorDelCenso(UUID personaId, String nombre, String apellidos, String estadoApp) {
    }

    record EducandoDelCenso(UUID id, String nombre, String apellidos, Seccion seccion, boolean mayorDeEdad,
                            EstadoDelTitular titular, List<TutorDelCenso> tutores) {
    }

    record CensoRespuesta(List<EducandoDelCenso> educandos) {
    }

    record TutorDeLaFicha(UUID personaId, String nombre, String apellidos, String parentesco, Integer ordenContacto,
                          Set<String> derechos, boolean decideTitular, String estadoApp) {
    }

    record InvitacionDelKraal(UUID id, UUID personaId, String correo, String estado, Instant creadaEn, Instant caducaEn) {
    }

    record CambioDeDerechosHecho(UUID tutorId, Set<String> antes, Set<String> despues, String origen, String motivo,
                                 UUID porCuentaId, Instant en) {
    }

    record FichaDeEducando(UUID id, String nombre, String apellidos, LocalDate fechaNacimiento, Seccion seccion,
                           String enElGrupoDesde, boolean mayorDeEdad, EstadoDelTitular titular, List<TutorDeLaFicha> tutores,
                           List<InvitacionDelKraal> invitaciones, List<CambioDeDerechosHecho> historialDeDerechos, long version) {
    }

    record CambioDeDerechos(Set<String> derechos, String motivo) {
    }

    record NuevaInvitacion(UUID id, UUID personaId, String correo) {
    }

    record LoteDeInvitaciones(List<NuevaInvitacion> invitaciones) {
    }

    record InvitacionesEnviadas(List<InvitacionDelKraal> invitaciones) {
    }

    record TutorNuevo(UUID id, String nombre, String apellidos, String parentesco, Set<String> derechos) {
    }

    record AltaDeEducando(UUID id, String nombre, String apellidos, LocalDate fechaNacimiento, UUID seccionId,
                          List<TutorNuevo> tutores) {
    }

    private static final java.util.regex.Pattern CORREO = java.util.regex.Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final Censo censo;
    private final Invitaciones invitaciones;

    CensoController(Censo censo, Invitaciones invitaciones) {
        this.censo = censo;
        this.invitaciones = invitaciones;
    }

    @GetMapping(path = "/v1/kraal/educandos", produces = "application/json")
    CensoRespuesta listar(@RequestParam(required = false) UUID seccion, @RequestParam(required = false) String q,
                          @RequestParam(required = false) Boolean mayores) {
        if (q != null && q.length() > 80) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        return new CensoRespuesta(censo.listar(seccion, q, mayores).stream().map(e -> new EducandoDelCenso(e.id(), e.nombre(),
                e.apellidos(), seccion(e.seccion()), e.mayorDeEdad(), titular(e.titular()),
                e.tutores().stream().map(t -> new TutorDelCenso(t.personaId(), t.nombre(), t.apellidos(), t.estadoApp())).toList()))
                .toList());
    }

    @PostMapping(path = "/v1/kraal/educandos", consumes = "application/json", produces = "application/json")
    FichaDeEducando alta(@RequestBody AltaDeEducando a) {
        if (a == null || a.tutores() == null) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        return ficha(censo.darDeAlta(new Censo.AltaManual(a.id(), a.nombre(), a.apellidos(), a.fechaNacimiento(), a.seccionId(),
                a.tutores().stream().map(t -> new Censo.TutorNuevo(t.id(), t.nombre(), t.apellidos(), t.parentesco(), t.derechos()))
                        .toList())));
    }

    @GetMapping(path = "/v1/kraal/educandos/{id}", produces = "application/json")
    FichaDeEducando ver(@PathVariable UUID id) {
        return ficha(censo.ficha(id));
    }

    @PutMapping(path = "/v1/kraal/educandos/{id}/tutores/{tutorId}/derechos", consumes = "application/json",
                produces = "application/json")
    FichaDeEducando cambiar(@PathVariable UUID id, @PathVariable UUID tutorId, @RequestBody CambioDeDerechos cambio) {
        if (cambio == null) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        return ficha(censo.cambiarDerechos(id, tutorId, cambio.derechos(), cambio.motivo()));
    }

    @PostMapping(path = "/v1/kraal/invitaciones", consumes = "application/json", produces = "application/json")
    InvitacionesEnviadas invitar(@RequestBody LoteDeInvitaciones lote) {
        if (lote == null || lote.invitaciones() == null || lote.invitaciones().isEmpty() || lote.invitaciones().size() > 100
            || lote.invitaciones().stream().anyMatch(i -> i.id() == null || i.personaId() == null || i.correo() == null
                    || i.correo().length() > 254 || !CORREO.matcher(i.correo()).matches())) {
            throw new ErrorDeNegocio("peticion-no-valida", 400);
        }
        return new InvitacionesEnviadas(invitaciones.invitar(lote.invitaciones().stream()
                .map(i -> new Invitaciones.Nueva(i.id(), i.personaId(), i.correo())).toList())
                .stream().map(CensoController::invitacion).toList());
    }

    @DeleteMapping(path = "/v1/kraal/invitaciones/{id}")
    ResponseEntity<Void> anular(@PathVariable UUID id) {
        invitaciones.anular(id);
        return ResponseEntity.noContent().build();
    }

    private static FichaDeEducando ficha(Censo.Ficha f) {
        Censo.Educando e = f.educando();
        return new FichaDeEducando(e.id(), e.nombre(), e.apellidos(), f.fechaNacimiento(), seccion(e.seccion()), f.enElGrupoDesde(),
                e.mayorDeEdad(), titular(e.titular()),
                e.tutores().stream().map(t -> new TutorDeLaFicha(t.personaId(), t.nombre(), t.apellidos(), t.parentesco(),
                        t.ordenContacto(), t.derechos(), t.decideTitular(), t.estadoApp())).toList(),
                f.invitaciones().stream().map(CensoController::invitacion).toList(),
                f.historial().stream().map(h -> new CambioDeDerechosHecho(h.tutorId(), h.antes(), h.despues(), h.origen(),
                        h.motivo(), h.porCuentaId(), h.en())).toList(),
                f.version());
    }

    private static InvitacionDelKraal invitacion(Invitaciones.Vista v) {
        return new InvitacionDelKraal(v.id(), v.personaId(), v.correo(), v.estado(), v.creadaEn(), v.caducaEn());
    }

    private static EstadoDelTitular titular(Censo.EstadoTitular t) {
        return t == null ? null : new EstadoDelTitular(t.estadoApp(), t.confirmado());
    }

    private static Seccion seccion(Familias.Seccion s) {
        return s == null ? null : new Seccion(s.id(), s.nombre(), s.tipo());
    }
}
