package app.mikraal.acceso.api;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Cuenta de mikraal, única en toda la plataforma (S1). Salvo el alta, todo actúa sobre la cuenta del contexto
 * actual (la de la sesión validada): una cuenta nunca lee ni cambia los datos de otra.
 */
public interface Cuentas {

    /**
     * Lo que llega del token validado y de la petición de alta.
     *
     * @param correo            correo del token
     * @param correoVerificado  el proveedor dice que el correo está verificado
     */
    record Alta(UUID id, String correo, boolean correoVerificado, boolean mayorDeEdad, String versionCondiciones,
                String idioma) {
    }

    record Vista(UUID id, String correo, String nombre, String apellidos, String telefono, String idioma,
                 String condicionesVersion, Instant condicionesAceptadasEn, long version) {
    }

    record ResultadoAlta(Vista cuenta, boolean creada) {
    }

    /** Campos a cambiar; null es «no se toca». */
    record CambioDeDatos(String nombre, String apellidos, String telefono, String idioma) {
    }

    record Vinculo(UUID tenantId, UUID personaId) {
    }

    /**
     * Crea la cuenta del sujeto del proveedor. Idempotente por sujeto: si ya existe, la devuelve sin cambiarla.
     * Publica {@code acceso.cuenta-creada.v1}.
     */
    ResultadoAlta completarAlta(String idpSujeto, Alta alta);

    /** La cuenta del contexto actual; {@link AltaPendiente} si no la hay. */
    Vista yo();

    /** Cambia datos de la cuenta del contexto actual. */
    Vista cambiarMisDatos(CambioDeDatos cambio);

    /** Vínculos vigentes de la cuenta del contexto actual, en todos sus grupos. */
    List<Vinculo> misVinculos();

    /** Si la cuenta del contexto actual tiene un vínculo vigente con esa persona de ese grupo. */
    boolean tengoVinculo(UUID tenantId, UUID personaId);

    /** Cierra todas las sesiones de la cuenta del contexto actual, aquí y en el proveedor de identidad. */
    void cerrarTodasMisSesiones();

    /** Idioma preferido de una cuenta, para lo que se envía fuera de una petición. */
    Optional<String> idiomaDe(UUID cuentaId);

    /**
     * Consulta (paquete 03): la cuenta vinculada hoy a cada persona del grupo activo que la tenga. Las personas sin
     * cuenta no aparecen. Exige grupo activo, y solo ve ese grupo.
     */
    java.util.Map<UUID, UUID> cuentasDePersonas(java.util.Collection<UUID> personas);
}
