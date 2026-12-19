package app.mikraal.grupo.api;

/**
 * Paquete 03. Proceso del sistema que publica {@code grupo.mayoria-de-edad-alcanzada.v1} una vez por educando que
 * cumple 18 años (hora de su grupo). Corre solo cada hora; se expone para las pruebas y para lanzarlo a mano.
 */
public interface RevisionDeMayorias {

    /** Devuelve cuántos eventos ha publicado. Idempotente. */
    int revisar();
}
