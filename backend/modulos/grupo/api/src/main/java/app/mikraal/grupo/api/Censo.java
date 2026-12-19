package app.mikraal.grupo.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Paquete 03. El censo del grupo activo para la web del kraal. Cada persona ve lo de sus secciones; la secretaría
 * y la coordinación de grupo, todo.
 */
public interface Censo {

    record EstadoTitular(String estadoApp, boolean confirmado) {
    }

    record TutorDelCenso(UUID personaId, String nombre, String apellidos, String parentesco, Integer ordenContacto,
                         Set<String> derechos, boolean decideTitular, String estadoApp) {
    }

    record Educando(UUID id, String nombre, String apellidos, Familias.Seccion seccion, boolean mayorDeEdad,
                    EstadoTitular titular, List<TutorDelCenso> tutores) {
    }

    record CambioHecho(UUID tutorId, Set<String> antes, Set<String> despues, String origen, String motivo, UUID porCuentaId,
                       Instant en) {
    }

    record Ficha(Educando educando, LocalDate fechaNacimiento, String enElGrupoDesde, List<Invitaciones.Vista> invitaciones,
                 List<CambioHecho> historial, long version) {
    }

    record TutorNuevo(UUID id, String nombre, String apellidos, String parentesco, Set<String> derechos) {
    }

    record AltaManual(UUID id, String nombre, String apellidos, LocalDate fechaNacimiento, UUID seccionId,
                      List<TutorNuevo> tutores) {
    }

    List<Educando> listar(UUID seccionId, String busqueda, Boolean soloMayores);

    /** 404 {@code no-encontrado} si no existe o está fuera de lo que la persona ve. */
    Ficha ficha(UUID educandoId);

    /** Coordinación del grupo, con motivo. Retirar tiene efecto antes de volver. */
    Ficha cambiarDerechos(UUID educandoId, UUID tutorPersonaId, Set<String> derechos, String motivo);

    /** Alta manual de un educando y sus tutores en la ronda abierta (secretaría o coordinación de grupo). */
    Ficha darDeAlta(AltaManual alta);
}
