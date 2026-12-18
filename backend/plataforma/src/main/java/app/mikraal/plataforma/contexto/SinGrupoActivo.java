package app.mikraal.plataforma.contexto;

import app.mikraal.plataforma.errores.ErrorDeNegocio;

/** Se intenta una operación de grupo sin grupo fijado en la sesión. Se rechaza antes de tocar la base de datos. */
public class SinGrupoActivo extends ErrorDeNegocio {

    public SinGrupoActivo() {
        super("sin-grupo-activo", 409);
    }
}
