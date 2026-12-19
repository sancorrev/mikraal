package app.mikraal.grupo.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Paquete 03. Lo que ve y hace una familia en el grupo activo: sus hijos y, si es mayor de edad y titular de su
 * ficha, quién puede actuar por ella. Los permisos se comprueban aquí, no en el BFF.
 */
public interface Familias {

    /** Derechos de un tutor sobre un educando, con el nombre de la API. */
    Set<String> DERECHOS = Set.of("ver", "documentar", "firmar", "pagar", "avisos", "recoger");

    record Seccion(UUID id, String nombre, String tipo) {
    }

    record Hijo(UUID id, String nombre, String apellidos, Seccion seccion, Set<String> misDerechos) {
    }

    record Tutor(UUID personaId, String nombre, String apellidos, String parentesco, Set<String> derechos, boolean soyYo,
                 boolean decideTitular, Instant confirmadaEn) {
    }

    record Ficha(UUID id, String nombre, String apellidos, LocalDate fechaNacimiento, Seccion seccion, String enElGrupoDesde,
                 boolean mayorDeEdad, boolean gestionaTitular, Set<String> misDerechos, List<Tutor> tutores, long version) {
    }

    /** Hijos de la cuenta en el grupo activo (tutor vigente). Sin «ver» se ven el nombre y la sección. */
    List<Hijo> misHijos();

    /** Ficha de un hijo. 404 {@code no-encontrado} si no es hijo de la cuenta; 403 {@code sin-derecho} sin «ver». */
    Ficha fichaDeHijo(UUID educandoId);

    /** Mi ficha si soy titular en el grupo activo; si no, 404 {@code no-es-titular}. */
    Ficha miFicha();

    /** El titular deja los derechos de uno de sus tutores exactamente así. Retirar tiene efecto antes de volver. */
    Ficha cambiarAutorizacion(UUID tutorPersonaId, Set<String> derechos);
}
