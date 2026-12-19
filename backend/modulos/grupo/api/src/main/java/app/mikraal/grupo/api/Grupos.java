package app.mikraal.grupo.api;

import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Consultas públicas sobre los grupos. */
public interface Grupos {

    List<UUID> ids();

    /**
     * Como qué está una persona en su grupo.
     *
     * @param familia tutor vigente de algún educando, o educando mayor de edad con pertenencia vigente
     * @param kraal   con algún cargo vigente
     */
    record ResumenDeVinculo(UUID grupoId, String grupoNombre, boolean familia, boolean kraal) {
    }

    /**
     * Resumen de una persona de un grupo con la que la cuenta del contexto actual tiene un vínculo vigente; si no
     * lo tiene, {@code SinVinculoEnElGrupo}. Trabaja en ese grupo aunque no sea el activo: sirve para ofrecer
     * los contextos antes de elegir uno.
     */
    ResumenDeVinculo resumenDeVinculo(UUID tenantId, UUID personaId);

    /** Zona horaria del grupo (hay grupos en Canarias). */
    Optional<ZoneId> zonaHoraria(UUID grupoId);
}
