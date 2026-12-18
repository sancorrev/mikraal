package app.mikraal.plataforma.idioma;

/** Se pide un texto que no existe en castellano: es un fallo del catálogo, no se inventa nada. */
public class TextoInexistente extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public TextoInexistente(String catalogo, String clave) {
        super("No existe el texto " + catalogo + ":" + clave + " en castellano");
    }
}
