package app.mikraal.acceso.api;

/**
 * Relación concedida: {@code sujeto} tiene {@code relacion} sobre {@code objeto}. El sujeto es una cuenta
 * ({@code cuenta:<id>}) u otro objeto (por ejemplo, el grupo de una sección).
 */
public record Tupla(Objeto sujeto, String relacion, Objeto objeto) {

    public static Tupla de(Objeto sujeto, String relacion, Objeto objeto) {
        return new Tupla(sujeto, relacion, objeto);
    }
}
