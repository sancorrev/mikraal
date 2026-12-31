package app.mikraal.app;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.platform.language.Language;
import app.mikraal.platform.language.TextCatalog;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

/**
 * Package 11: «ninguna notificación push contiene datos de salud, importes ni motivos de rechazo (hay un test que
 * recorre todas las plantillas)». It walks every text the server writes, in every language, not only the queue's: a new
 * catalog fails until someone reviews it and writes down here what its fields are.
 */
class NotificationTemplatesTest {

    /** What each catalog can name. Only harmless fields: the group, the section, the last day, an id for a link. */
    static final Map<String, Set<String>> REVIEWED = new TreeMap<>(Map.of(
            "notifications", Set.of("{group}", "{section}", "{deadline}"),
            "invitation", Set.of("{0}", "{1}"),
            "receipt", Set.of(),
            "payment-board", Set.of("{0}"),
            "data-export", Set.of()));

    /** What is not sent to anybody: the family or the treasury opens it with its session, and it exists to say what was paid. */
    private static final Set<String> DOCUMENTS = Set.of("receipt", "data-export", "payment-board");

    private static final Pattern PLACEHOLDER = Pattern.compile("\\{[^}]*}?");

    /** Stems that would give away health, an amount or a decision and its reason, in the four languages. */
    private static final Pattern FORBIDDEN = Pattern.compile("(?iu)("
            + "salud|salut|osasun|al[eè]rg|alergi|medic|medik|m[eé]dic|enferm|malalt|gaixo|diagn[oò]s|vacun|bakun|dosis|dosi\\b"
            + "|tratam|tractam|asma|epilep|diabet|intoleran|cel[ií]a|dieta|discapa|sanitari"
            + "|€|\\beuros?\\b|importe?\\b|zenbateko|\\d+[.,]\\d{2}\\b|\\bcuota|\\bquota|kuota"
            + "|rechaz|rebutj|refus|denega|ukatu|motiv|arrazoi|admiti|adm[eè]s|incorrect|incorrecte)");

    static List<String> problems(String text, Set<String> allowed) {
        List<String> r = new ArrayList<>();
        Matcher p = PLACEHOLDER.matcher(text);
        while (p.find()) {
            if (!allowed.contains(p.group())) {
                r.add("field " + p.group());
            }
        }
        Matcher f = FORBIDDEN.matcher(text);
        while (f.find()) {
            r.add("word " + f.group());
        }
        return r;
    }

    @Test
    void no_template_in_any_language_has_health_amounts_or_reasons() throws Exception {
        Map<String, List<String>> wrong = new TreeMap<>();
        int seen = 0;
        for (Resource f : new PathMatchingResourcePatternResolver().getResources("classpath*:texts/*.properties")) {
            String catalog = f.getFilename().substring(0, f.getFilename().indexOf('.'));
            if (DOCUMENTS.contains(catalog)) {
                continue;
            }
            Properties p = new Properties();
            p.load(new java.io.StringReader(f.getContentAsString(StandardCharsets.UTF_8)));
            for (String key : p.stringPropertyNames()) {
                seen++;
                List<String> bad = problems(p.getProperty(key), REVIEWED.getOrDefault(catalog, Set.of()));
                if (!bad.isEmpty()) {
                    wrong.put(f.getFilename() + ":" + key, bad);
                }
            }
        }
        assertThat(wrong).isEmpty();
        assertThat(seen).isGreaterThanOrEqualTo(64);
    }

    @Test
    void every_catalog_has_been_reviewed_and_has_its_spanish() {
        TextCatalog texts = new TextCatalog();
        assertThat(texts.catalogs()).isEqualTo(REVIEWED.keySet());
        texts.catalogs().forEach(c -> assertThat(texts.keysWithoutSpanish(c)).as(c).isEmpty());
        for (String key : List.of("notice.push.title", "notice.push.body", "notice.email.subject", "notice.email.body")) {
            assertThat(texts.text("notifications", key, Language.EU_ES)).as(key).isNotBlank();
        }
    }

    /** So that the check above cannot pass because it looks at nothing. */
    @Test
    void the_check_does_find_what_it_looks_for() {
        Set<String> allowed = Set.of("{group}");
        for (String bad : List.of("Tu hija tiene alergia al huevo", "La ficha de salud está pendiente", "Fitxa de salut pendent",
                "Osasun fitxa", "Debes 12,50", "Paga la cuota", "Tienes un recibo de 20 €", "Rechazado: no se lee", "El motivo está en la app",
                "{reason}", "{amount}", "{member}", "{0}", "{group")) {
            assertThat(problems(bad, allowed)).as(bad).isNotEmpty();
        }
        assertThat(problems("Hay novedades en el {group}. Ábrelo en la app.", allowed)).isEmpty();
    }
}
