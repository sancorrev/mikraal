package app.mikraal.acceso.api;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Único punto de decisión de permisos (OpenFGA detrás). Ningún módulo decide con {@code if} de roles: pregunta
 * aquí. Los permisos se comprueban en el módulo, no solo en el BFF.
 */
public interface Permisos {

    boolean puede(UUID cuentaId, String relacion, Objeto objeto);

    /** Lanza {@link SinPermiso} si la cuenta no tiene la relación. */
    default void exigir(UUID cuentaId, String relacion, Objeto objeto) {
        if (cuentaId == null || !puede(cuentaId, relacion, objeto)) {
            throw new SinPermiso();
        }
    }

    /** Ids de los objetos del tipo sobre los que la cuenta tiene la relación. */
    List<UUID> objetosCon(UUID cuentaId, String relacion, String tipo);

    void conceder(Collection<Tupla> tuplas);

    void retirar(Collection<Tupla> tuplas);
}
