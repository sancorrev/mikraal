package app.mikraal.acceso.api;

import app.mikraal.plataforma.errores.ErrorDeNegocio;

/** El correo de la cuenta no está verificado en el proveedor de identidad. */
public class CorreoSinVerificar extends ErrorDeNegocio {

    private static final long serialVersionUID = 1L;

    public CorreoSinVerificar() {
        super("correo-sin-verificar", 403);
    }
}
