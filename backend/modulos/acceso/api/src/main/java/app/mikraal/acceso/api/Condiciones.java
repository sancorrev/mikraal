package app.mikraal.acceso.api;

/** Versión vigente de las condiciones. Los textos son de muestra, marcados BORRADOR, hasta que los redacte un profesional (D6). */
public interface Condiciones {

    record Vigentes(String version, boolean borrador, String urlCondiciones, String urlPrivacidad) {
    }

    Vigentes vigentes();
}
