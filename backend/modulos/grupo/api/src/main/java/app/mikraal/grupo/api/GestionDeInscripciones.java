package app.mikraal.grupo.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Paquete 04. La web del kraal: solicitudes del grupo activo, admitir, lista de espera, rechazar, bloquear una
 * cuenta y las peticiones «Ya estoy en este grupo». Cada coordinación de sección ve solo las de su sección.
 */
public interface GestionDeInscripciones {

    record Ocupacion(Familias.Seccion seccion, int ocupadas, Integer tope) {
    }

    record EnBandeja(UUID id, String estado, String para, String nombre, String apellidos, LocalDate fechaNacimiento,
                     int edadDeRonda, Familias.Seccion seccion, Instant enviadaEn, Instant enEsperaDesde,
                     List<String> avisos) {
    }

    record Bandeja(List<Ocupacion> secciones, List<EnBandeja> inscripciones) {
    }

    record TutorSolicitado(int indice, String nombre, String apellidos, String parentesco, String correo,
                           boolean solicitante) {
    }

    record Detalle(EnBandeja resumen, String hermanosEnElGrupo, List<UUID> posiblesDuplicados,
                   List<TutorSolicitado> tutores, Inscripciones.Contacto contactoEmergencia, String correoDelEducando,
                   String mensajeFamilia, String notaInterna, UUID educandoId, Instant resueltaEn, long version) {
    }

    record Admision(boolean confirmarSobreTope, UUID seccionId, Map<Integer, Set<String>> derechos) {
    }

    record PeticionVista(UUID id, String nombre, String apellidos, LocalDate fechaNacimiento, Instant creadaEn,
                         UUID coincideCon) {
    }

    Bandeja listar(String estado, UUID seccionId);

    Detalle detalle(UUID id);

    Detalle admitir(UUID id, Admision admision);

    Detalle esperar(UUID id);

    Detalle rechazar(UUID id, String mensajeFamilia, String notaInterna);

    void bloquearCuenta(UUID solicitudId);

    List<PeticionVista> peticionesDeVinculo();

    void atenderPeticion(UUID id);
}
