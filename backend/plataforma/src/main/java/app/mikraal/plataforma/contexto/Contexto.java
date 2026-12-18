package app.mikraal.plataforma.contexto;

import java.util.Optional;
import java.util.UUID;

/**
 * Quién actúa y en qué grupo. Sale siempre de la sesión validada (o del sistema, para el repartidor de
 * eventos), nunca de un parámetro de la petición.
 *
 * @param cuentaId   cuenta que actúa; nula para procesos del sistema o peticiones sin cuenta
 * @param tenantId   grupo activo; nulo si todavía no hay grupo fijado
 * @param enNombreDe cargo o vínculo en nombre del que actúa (por ejemplo, {@code cargo:secretaria}); puede ser nulo
 */
public record Contexto(UUID cuentaId, UUID tenantId, String enNombreDe) {

    public static final String SISTEMA = "sistema";

    public static Contexto sistema(UUID tenantId) {
        return new Contexto(null, tenantId, SISTEMA);
    }

    public static Contexto deCuenta(UUID cuentaId, UUID tenantId) {
        return new Contexto(cuentaId, tenantId, null);
    }

    public Optional<UUID> tenant() {
        return Optional.ofNullable(tenantId);
    }

    public Optional<UUID> cuenta() {
        return Optional.ofNullable(cuentaId);
    }

    public Contexto enNombreDe(String cargoOVinculo) {
        return new Contexto(cuentaId, tenantId, cargoOVinculo);
    }
}
