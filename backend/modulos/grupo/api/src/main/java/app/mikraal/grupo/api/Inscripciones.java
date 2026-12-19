package app.mikraal.grupo.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Paquete 04. Las solicitudes de inscripción vistas por la cuenta que las envía, que aún no pertenece al grupo.
 * Solo sus solicitudes: ni la nota interna ni nada más del grupo.
 */
public interface Inscripciones {

    record DatosEducando(String nombre, String apellidos, LocalDate fechaNacimiento, String hermanosEnElGrupo) {
    }

    record TutorInscrito(String nombre, String apellidos, String parentesco, String correo, boolean soyYo) {
    }

    record Contacto(String nombre, String telefono) {
    }

    record Borrador(UUID id, UUID grupoId, String codigoEnlace, String para, DatosEducando educando,
                    List<TutorInscrito> tutores, Contacto contactoEmergencia, String correoDelEducando) {
    }

    record Solicitud(UUID id, UUID grupoId, String grupoNombre, String para, String estado, DatosEducando educando,
                     String rondaNombre, Familias.Seccion seccionPrevista, List<TutorInscrito> tutores,
                     Contacto contactoEmergencia, String correoDelEducando, String mensajeDelGrupo, Instant enviadaEn,
                     Instant enEsperaDesde, Instant resueltaEn, long version) {
    }

    List<Solicitud> mias();

    Solicitud mia(UUID id);

    /** Crea o sustituye el borrador (idempotente por id). El correo verificado es el de quien solicita. */
    Solicitud guardar(Borrador borrador, String correoVerificado);

    Solicitud enviar(UUID id);

    Solicitud retirar(UUID id);
}
