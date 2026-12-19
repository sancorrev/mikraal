package app.mikraal.app.bff.familia;

import app.mikraal.grupo.api.Familias;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Paquete 03. Hijos, ficha y «Quién puede actuar por mí» para la app de familias. Solo adapta: los permisos se
 * comprueban en el módulo grupo. Tipos propios de la API de familias (sin contacto de otros tutores).
 */
@RestController
class HijosController {

    record Seccion(UUID id, String nombre, String tipo) {
    }

    record Hijo(UUID id, String nombre, String apellidos, Seccion seccion, Set<String> misDerechos) {
    }

    record MisHijos(List<Hijo> hijos) {
    }

    record TutorVisto(UUID personaId, String nombre, String apellidos, String parentesco, Set<String> derechos, boolean soyYo) {
    }

    record PersonaNombrada(UUID personaId, String nombre, String apellidos) {
    }

    record FichaDeHijo(UUID id, String nombre, String apellidos, LocalDate fechaNacimiento, Seccion seccion,
                       String enElGrupoDesde, boolean mayorDeEdad, boolean gestionaTitular, Set<String> misDerechos,
                       List<TutorVisto> tutores, List<PersonaNombrada> autorizadosARecoger, long version) {
    }

    record Autorizacion(UUID personaId, String nombre, String apellidos, String parentesco, Set<String> derechos,
                        Instant confirmadaEn) {
    }

    record MiFicha(UUID id, String nombre, String apellidos, LocalDate fechaNacimiento, Seccion seccion, String enElGrupoDesde,
                   List<Autorizacion> autorizaciones, long version) {
    }

    record CambioDeAutorizacion(Set<String> derechos) {
    }

    private final Familias familias;

    HijosController(Familias familias) {
        this.familias = familias;
    }

    @GetMapping(path = "/v1/familia/hijos", produces = "application/json")
    MisHijos hijos() {
        return new MisHijos(familias.misHijos().stream()
                .map(h -> new Hijo(h.id(), h.nombre(), h.apellidos(), seccion(h.seccion()), h.misDerechos())).toList());
    }

    @GetMapping(path = "/v1/familia/hijos/{id}", produces = "application/json")
    FichaDeHijo hijo(@PathVariable UUID id) {
        Familias.Ficha f = familias.fichaDeHijo(id);
        return new FichaDeHijo(f.id(), f.nombre(), f.apellidos(), f.fechaNacimiento(), seccion(f.seccion()), f.enElGrupoDesde(),
                f.mayorDeEdad(), f.gestionaTitular(), f.misDerechos(),
                f.tutores().stream().map(t -> new TutorVisto(t.personaId(), t.nombre(), t.apellidos(), t.parentesco(),
                        t.derechos(), t.soyYo())).toList(),
                f.tutores().stream().filter(t -> t.derechos().contains("recoger"))
                        .map(t -> new PersonaNombrada(t.personaId(), t.nombre(), t.apellidos())).toList(),
                f.version());
    }

    @GetMapping(path = "/v1/familia/yo/ficha", produces = "application/json")
    MiFicha miFicha() {
        return miFicha(familias.miFicha());
    }

    @PutMapping(path = "/v1/familia/yo/autorizaciones/{personaId}", consumes = "application/json", produces = "application/json")
    MiFicha cambiar(@PathVariable UUID personaId, @RequestBody CambioDeAutorizacion cambio) {
        return miFicha(familias.cambiarAutorizacion(personaId, cambio.derechos()));
    }

    private static MiFicha miFicha(Familias.Ficha f) {
        return new MiFicha(f.id(), f.nombre(), f.apellidos(), f.fechaNacimiento(), seccion(f.seccion()), f.enElGrupoDesde(),
                f.tutores().stream().map(t -> new Autorizacion(t.personaId(), t.nombre(), t.apellidos(), t.parentesco(),
                        t.derechos(), t.confirmadaEn())).toList(),
                f.version());
    }

    private static Seccion seccion(Familias.Seccion s) {
        return s == null ? null : new Seccion(s.id(), s.nombre(), s.tipo());
    }
}
