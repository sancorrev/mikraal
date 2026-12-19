package app.mikraal.acceso.api;

import app.mikraal.plataforma.errores.ErrorDeNegocio;

/** Para crear una cuenta hay que confirmar la mayoría de edad. */
public class MayoriaDeEdadNoConfirmada extends ErrorDeNegocio {

    private static final long serialVersionUID = 1L;

    public MayoriaDeEdadNoConfirmada() {
        super("mayoria-de-edad-no-confirmada", 400);
    }
}
