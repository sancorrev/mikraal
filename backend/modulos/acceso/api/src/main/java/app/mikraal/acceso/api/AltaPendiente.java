package app.mikraal.acceso.api;

import app.mikraal.plataforma.errores.ErrorDeNegocio;

/** La persona ha entrado en el proveedor pero aún no ha completado el alta en mikraal. */
public class AltaPendiente extends ErrorDeNegocio {

    private static final long serialVersionUID = 1L;

    public AltaPendiente() {
        super("alta-pendiente", 404);
    }
}
