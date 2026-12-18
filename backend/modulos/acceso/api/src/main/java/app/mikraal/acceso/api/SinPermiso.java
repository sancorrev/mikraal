package app.mikraal.acceso.api;

import app.mikraal.plataforma.errores.ErrorDeNegocio;

/** La cuenta no puede hacer esto. No dice si el objeto existe. */
public class SinPermiso extends ErrorDeNegocio {

    public SinPermiso() {
        super("sin-permiso", 403);
    }
}
