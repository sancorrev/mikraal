package app.mikraal.platform.language;

/** A text missing in Spanish was requested: it is a catalog bug, nothing is invented. */
public class MissingText extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public MissingText(String catalog, String key) {
        super("Missing text " + catalog + ":" + key + " in Spanish");
    }
}
