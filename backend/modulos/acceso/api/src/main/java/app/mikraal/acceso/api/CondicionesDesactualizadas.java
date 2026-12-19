package app.mikraal.acceso.api;

import app.mikraal.plataforma.errores.ErrorDeNegocio;
import java.util.Map;

/** La versión de las condiciones aceptada no es la vigente. */
public class CondicionesDesactualizadas extends ErrorDeNegocio {

    private static final long serialVersionUID = 1L;

    public CondicionesDesactualizadas(String versionVigente) {
        super("condiciones-desactualizadas", 409, Map.of("versionVigente", versionVigente));
    }
}
