package app.mikraal.acceso.interno;

import app.mikraal.plataforma.errores.ErrorDeNegocio;

/** OpenFGA no responde. Se falla cerrado: sin decisión de permisos no se hace nada. */
class PermisosNoDisponibles extends ErrorDeNegocio {

    private final String causa;

    PermisosNoDisponibles(String causa) {
        super("permisos-no-disponibles", 503);
        this.causa = causa;
    }

    String causa() {
        return causa;
    }
}
