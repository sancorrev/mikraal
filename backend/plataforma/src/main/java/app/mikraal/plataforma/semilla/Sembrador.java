package app.mikraal.plataforma.semilla;

/**
 * Parte de la semilla que carga un módulo. Solo se ejecuta con {@code make semilla} (perfil local con
 * {@code mikraal.semilla.activa=true}). Debe ser idempotente: ejecutarla dos veces deja lo mismo.
 */
public interface Sembrador {

    /** Orden de ejecución: primero los datos de los que dependen otros (grupo antes que acceso). */
    int orden();

    void sembrar(Semilla semilla);
}
