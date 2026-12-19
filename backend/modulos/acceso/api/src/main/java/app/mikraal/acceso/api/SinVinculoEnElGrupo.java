package app.mikraal.acceso.api;

import app.mikraal.plataforma.errores.ErrorDeNegocio;

/** La cuenta no tiene un vínculo vigente en ese grupo. */
public class SinVinculoEnElGrupo extends ErrorDeNegocio {

    private static final long serialVersionUID = 1L;

    public SinVinculoEnElGrupo() {
        super("sin-vinculo-en-el-grupo", 403);
    }
}
