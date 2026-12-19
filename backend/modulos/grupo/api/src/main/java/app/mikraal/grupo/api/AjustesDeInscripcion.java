package app.mikraal.grupo.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Paquete 04. Ajustes de inscripción del grupo activo. Solo la coordinación de grupo. */
public interface AjustesDeInscripcion {

    record Enlace(String codigo, String url, Instant creadoEn) {
    }

    record Ajustes(boolean verificado, String visibilidad, boolean plazoAbierto, Enlace enlace,
                   List<GestionDeInscripciones.Ocupacion> secciones, GruposPublicos.FichaPublica vistaPrevia) {
    }

    record Tope(UUID seccionId, Integer tope) {
    }

    Ajustes ver();

    Ajustes cambiar(String visibilidad, boolean plazoAbierto, List<Tope> topes);

    Ajustes renovarEnlace();
}
