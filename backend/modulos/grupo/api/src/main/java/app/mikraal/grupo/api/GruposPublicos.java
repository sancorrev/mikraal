package app.mikraal.grupo.api;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Paquete 04. Encontrar un grupo y avisarle de que ya se está en él. Es lo único que una cuenta ve de un grupo al
 * que no pertenece: la ficha pública, que sale de una proyección con solo los campos públicos.
 */
public interface GruposPublicos {

    record SeccionPublica(String tipo, String nombre, int edadMin, int edadMax) {
    }

    /** Exactamente los campos públicos. Nunca direcciones, horarios, scouters, número de educandos ni plazas. */
    record FichaPublica(UUID id, String nombre, String municipio, boolean plazoAbierto, String rondaNombre,
                        List<SeccionPublica> secciones) {
    }

    record Pagina(List<FichaPublica> grupos, int pagina, boolean hayMas) {
    }

    record PeticionDeVinculo(UUID id, UUID grupoId, String codigoEnlace, String nombre, String apellidos,
                             LocalDate fechaNacimiento) {
    }

    /** Grupos verificados y buscables. Al menos 3 letras, sin distinguir tildes. */
    Pagina buscar(String texto, int pagina);

    /** 404 si no es buscable, no está verificado o no existe: no se distinguen. */
    FichaPublica ficha(UUID grupoId);

    /** 404 si el código no existe, se renovó o el grupo no está verificado. */
    FichaPublica porEnlace(String codigo);

    /** «Ya estoy en este grupo». Responde igual exista o no el educando: no lo busca. */
    UUID pedirVinculo(PeticionDeVinculo peticion);
}
