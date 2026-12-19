package app.mikraal.platform.language;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.context.i18n.LocaleContextHolder;

/**
 * The four mikraal languages. Valencian falls back to Catalan and any other to Spanish. The API returns
 * codes, not texts; the language only decides what the server writes (emails and notifications).
 */
public enum Language {
    ES_ES("es-ES", null),
    CA_ES("ca-ES", ES_ES),
    CA_ES_VALENCIA("ca-ES-valencia", CA_ES),
    EU_ES("eu-ES", ES_ES);

    private final String label;
    private final Language down;

    Language(String label, Language down) {
        this.label = label;
        this.down = down;
    }

    public String label() {
        return label;
    }

    /** This language and its fallbacks, in order: Valencian, Catalan, Spanish. */
    public List<Language> chain() {
        List<Language> r = new ArrayList<>();
        for (Language i = this; i != null; i = i.down) {
            r.add(i);
        }
        return r;
    }

    public Locale locale() {
        return Locale.forLanguageTag(label);
    }

    public static Optional<Language> fromLabel(String label) {
        for (Language i : values()) {
            if (i.label.equalsIgnoreCase(label)) {
                return Optional.of(i);
            }
        }
        return Optional.empty();
    }

    /** The supported language matching any BCP 47 tag, or empty if none. */
    static Optional<Language> fromAnyLabel(String label) {
        String e = label.trim().toLowerCase(Locale.ROOT).replace('_', '-');
        String language = e.split("-", 2)[0];
        return switch (language) {
            case "ca" -> Optional.of(List.of(e.split("-")).contains("valencia") ? CA_ES_VALENCIA : CA_ES);
            case "eu" -> Optional.of(EU_ES);
            case "es" -> Optional.of(ES_ES);
            default -> Optional.empty();
        };
    }

    public static Language of(Locale locale) {
        return locale == null ? ES_ES : fromAnyLabel(locale.toLanguageTag()).orElse(ES_ES);
    }

    /**
     * Resolves an Accept-Language header: the first supported language by preference order (q), and if there
     * is none, Spanish. A malformed header also gives Spanish.
     */
    public static Language fromAcceptLanguage(String header) {
        if (header == null || header.isBlank()) {
            return ES_ES;
        }
        record Range(String label, double q, int order) {
        }
        List<Range> ranges = new ArrayList<>();
        String[] parts = header.split(",");
        for (int n = 0; n < parts.length; n++) {
            String[] chunks = parts[n].split(";");
            String label = chunks[0].trim();
            double q = 1.0;
            for (int k = 1; k < chunks.length; k++) {
                String t = chunks[k].trim();
                if (t.startsWith("q=")) {
                    try {
                        q = Double.parseDouble(t.substring(2));
                    } catch (NumberFormatException e) {
                        q = 0;
                    }
                }
            }
            if (!label.isEmpty() && !label.equals("*") && q > 0) {
                ranges.add(new Range(label, q, n));
            }
        }
        return ranges.stream()
                .sorted(Comparator.comparingDouble(Range::q).reversed().thenComparingInt(Range::order))
                .map(r -> fromAnyLabel(r.label()))
                .flatMap(Optional::stream)
                .findFirst()
                .orElse(ES_ES);
    }

    /** The language of the current request (set by the web layer from Accept-Language); otherwise Spanish. */
    public static Language current() {
        return of(LocaleContextHolder.getLocale());
    }
}
