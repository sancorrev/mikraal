package app.mikraal.acceso.interno;

import app.mikraal.acceso.api.Condiciones;

/**
 * Condiciones vigentes desde la configuración. Mientras la versión empiece por BORRADOR (textos de muestra,
 * D6), el backend no arranca salvo que se permita expresamente (solo en local y en pruebas).
 */
record CondicionesConfiguradas(Vigentes vigentes) implements Condiciones {

    static CondicionesConfiguradas de(String version, String urlCondiciones, String urlPrivacidad, boolean permitirBorrador) {
        boolean borrador = version.toUpperCase(java.util.Locale.ROOT).startsWith("BORRADOR");
        if (borrador && !permitirBorrador) {
            throw new IllegalStateException("Las condiciones son un BORRADOR (D6): no se puede arrancar en este entorno");
        }
        return new CondicionesConfiguradas(new Vigentes(version, borrador, urlCondiciones, urlPrivacidad));
    }
}
