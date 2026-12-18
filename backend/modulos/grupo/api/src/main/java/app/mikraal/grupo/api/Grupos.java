package app.mikraal.grupo.api;

import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Consultas públicas sobre los grupos. */
public interface Grupos {

    List<UUID> ids();

    /** Zona horaria del grupo (hay grupos en Canarias). */
    Optional<ZoneId> zonaHoraria(UUID grupoId);
}
