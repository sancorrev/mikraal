package app.mikraal.plataforma.cifrado;

import app.mikraal.plataforma.errores.ErrorDeNegocio;

/** Se intenta cifrar con la clave de una ronda ya destruida. */
public class ClaveDestruida extends ErrorDeNegocio {

    public ClaveDestruida() {
        super("clave-de-ronda-destruida", 409);
    }
}
