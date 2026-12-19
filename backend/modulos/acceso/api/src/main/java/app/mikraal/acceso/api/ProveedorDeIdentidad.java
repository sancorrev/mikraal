package app.mikraal.acceso.api;

/**
 * Lo que el backend pide al proveedor de identidad (D4: aún por decidir). Solo {@code acceso} lo usa; ningún
 * módulo sabe cuál es. En local, el adaptador de Keycloak.
 */
public interface ProveedorDeIdentidad {

    /** Revoca todas las sesiones y tokens de refresco del sujeto. */
    void cerrarSesiones(String idpSujeto);
}
