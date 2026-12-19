package app.mikraal.grupo.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Paquete 03. Invitaciones de un solo uso, de 14 días, a tutores y a educandos mayores de edad. Las acepta solo la
 * cuenta cuyo correo verificado es el de la invitación: el correo llega del token validado, nunca de la petición.
 */
public interface Invitaciones {

    record PersonaNombrada(UUID personaId, String nombre, String apellidos) {
    }

    record Pendiente(UUID id, UUID grupoId, String grupoNombre, String tipo, List<PersonaNombrada> personas, Instant caducaEn) {
    }

    record Aceptada(UUID grupoId, String tipo) {
    }

    record Nueva(UUID id, UUID personaId, String correo) {
    }

    record Vista(UUID id, UUID personaId, String correo, String estado, Instant creadaEn, Instant caducaEn) {
    }

    /** Pendientes para el correo verificado de la cuenta, en cualquier grupo. */
    List<Pendiente> mias(String correoVerificado);

    Aceptada aceptar(UUID invitacionId, String correoVerificado);

    /** «No son mis hijos»: no vincula y la secretaría lo ve. */
    void rechazar(UUID invitacionId, String correoVerificado);

    /** Kraal: invitar o reenviar en el grupo activo (secretaría o coordinación de grupo). */
    List<Vista> invitar(List<Nueva> nuevas);

    /** Kraal: anular una invitación pendiente del grupo activo. */
    void anular(UUID invitacionId);
}
