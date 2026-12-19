package app.mikraal.acceso.api;

import java.util.Optional;
import java.util.UUID;

/**
 * Sesión en servidor (S2). El grupo activo sale de aquí, por el {@code sid} del token validado, y nunca de un
 * parámetro de la petición.
 */
public interface Sesiones {

    /**
     * @param cuentaId cuenta de mikraal; vacía si la persona aún no ha completado el alta
     * @param tenantId grupo activo; vacío si no ha elegido ninguno
     * @param cerrada  la sesión se cerró (cerrar todas las sesiones): la petición se rechaza
     */
    record SesionResuelta(Optional<UUID> cuentaId, Optional<UUID> tenantId, boolean cerrada) {

        public SesionResuelta(Optional<UUID> cuentaId, Optional<UUID> tenantId) {
            this(cuentaId, tenantId, false);
        }
    }

    /** Resuelve el sujeto del proveedor de identidad y el {@code sid} del token. */
    SesionResuelta resolver(String idpSujeto, String sid);

    /**
     * Fija el grupo activo de la sesión de la cuenta. Solo si la cuenta tiene un vínculo o un cargo vigente en
     * ese grupo; si no, {@link SinVinculoEnElGrupo}. Lo usa {@code PUT /v1/sesion/contexto} (paquete 02).
     */
    void fijarGrupo(UUID cuentaId, String sid, UUID tenantId);
}
