package app.mikraal.plataforma.idioma;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.context.i18n.LocaleContextHolder;

/**
 * Los cuatro idiomas de mikraal. El valenciano cae al catalán y cualquier otro al castellano. La API devuelve
 * códigos y no textos; el idioma solo decide lo que redacta el servidor (correos y notificaciones).
 */
public enum Idioma {
    ES_ES("es-ES", null),
    CA_ES("ca-ES", ES_ES),
    CA_ES_VALENCIA("ca-ES-valencia", CA_ES),
    EU_ES("eu-ES", ES_ES);

    private final String etiqueta;
    private final Idioma caida;

    Idioma(String etiqueta, Idioma caida) {
        this.etiqueta = etiqueta;
        this.caida = caida;
    }

    public String etiqueta() {
        return etiqueta;
    }

    /** Este idioma y los de caída, en orden: valenciano, catalán, castellano. */
    public List<Idioma> cadena() {
        List<Idioma> r = new ArrayList<>();
        for (Idioma i = this; i != null; i = i.caida) {
            r.add(i);
        }
        return r;
    }

    public Locale locale() {
        return Locale.forLanguageTag(etiqueta);
    }

    public static Optional<Idioma> deEtiqueta(String etiqueta) {
        for (Idioma i : values()) {
            if (i.etiqueta.equalsIgnoreCase(etiqueta)) {
                return Optional.of(i);
            }
        }
        return Optional.empty();
    }

    /** El idioma admitido que corresponde a una etiqueta BCP 47 cualquiera, o vacío si ninguno. */
    static Optional<Idioma> deCualquierEtiqueta(String etiqueta) {
        String e = etiqueta.trim().toLowerCase(Locale.ROOT).replace('_', '-');
        String lengua = e.split("-", 2)[0];
        return switch (lengua) {
            case "ca" -> Optional.of(List.of(e.split("-")).contains("valencia") ? CA_ES_VALENCIA : CA_ES);
            case "eu" -> Optional.of(EU_ES);
            case "es" -> Optional.of(ES_ES);
            default -> Optional.empty();
        };
    }

    public static Idioma de(Locale locale) {
        return locale == null ? ES_ES : deCualquierEtiqueta(locale.toLanguageTag()).orElse(ES_ES);
    }

    /**
     * Resuelve una cabecera Accept-Language: el primer idioma admitido por orden de preferencia (q), y si no
     * hay ninguno, castellano. Una cabecera mal formada también da castellano.
     */
    public static Idioma deAcceptLanguage(String cabecera) {
        if (cabecera == null || cabecera.isBlank()) {
            return ES_ES;
        }
        record Rango(String etiqueta, double q, int orden) {
        }
        List<Rango> rangos = new ArrayList<>();
        String[] partes = cabecera.split(",");
        for (int n = 0; n < partes.length; n++) {
            String[] trozos = partes[n].split(";");
            String etiqueta = trozos[0].trim();
            double q = 1.0;
            for (int k = 1; k < trozos.length; k++) {
                String t = trozos[k].trim();
                if (t.startsWith("q=")) {
                    try {
                        q = Double.parseDouble(t.substring(2));
                    } catch (NumberFormatException e) {
                        q = 0;
                    }
                }
            }
            if (!etiqueta.isEmpty() && !etiqueta.equals("*") && q > 0) {
                rangos.add(new Rango(etiqueta, q, n));
            }
        }
        return rangos.stream()
                .sorted(Comparator.comparingDouble(Rango::q).reversed().thenComparingInt(Rango::orden))
                .map(r -> deCualquierEtiqueta(r.etiqueta()))
                .flatMap(Optional::stream)
                .findFirst()
                .orElse(ES_ES);
    }

    /** El idioma de la petición en curso (lo fija la capa web a partir de Accept-Language); si no hay, castellano. */
    public static Idioma actual() {
        return de(LocaleContextHolder.getLocale());
    }
}
