package app.mikraal.plataforma.errores;

import java.util.Map;

/**
 * Error con un {@code codigo} estable que viaja en el {@code problem+json}. El texto lo pone el cliente en el
 * idioma de la persona. Los detalles nunca llevan datos personales.
 */
public class ErrorDeNegocio extends RuntimeException {

    private final String codigo;
    private final int estado;
    private final Map<String, Object> detalles;

    public ErrorDeNegocio(String codigo, int estado) {
        this(codigo, estado, Map.of());
    }

    public ErrorDeNegocio(String codigo, int estado, Map<String, Object> detalles) {
        super(codigo, null, false, false);
        this.codigo = codigo;
        this.estado = estado;
        this.detalles = Map.copyOf(detalles);
    }

    public String codigo() {
        return codigo;
    }

    public int estado() {
        return estado;
    }

    public Map<String, Object> detalles() {
        return detalles;
    }
}
