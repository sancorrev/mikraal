package app.mikraal.access.internal;

import java.io.InputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import app.mikraal.access.api.LegalTexts;
import app.mikraal.platform.language.Language;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.SafeConstructor;

/**
 * The legal texts from a file. The shipped ones are samples (D6) and carry the word BORRADOR: while any is left the backend
 * does not start unless drafts are allowed (only locally and in tests).
 */
final class ConfiguredLegalTexts implements LegalTexts {

    static final String DRAFT_MARK = "BORRADOR";
    static final List<String> DOCUMENTS = List.of("notice", "privacy", "cookies");

    private final Map<String, Map<Language, Text>> texts;

    private ConfiguredLegalTexts(Map<String, Map<Language, Text>> texts) {
        this.texts = texts;
    }

    static ConfiguredLegalTexts load(InputStream yaml, boolean allowDraft) {
        Map<?, ?> root = new Yaml(new SafeConstructor(new LoaderOptions())).load(yaml);
        Map<String, Map<Language, Text>> r = new HashMap<>();
        for (String document : DOCUMENTS) {
            if (!(root.get(document) instanceof Map<?, ?> d) || !(d.get("texts") instanceof Map<?, ?> of) || !of.containsKey("es-ES")) {
                throw new IllegalStateException("The legal text «" + document + "» needs a version and its Spanish text");
            }
            Map<Language, Text> byLanguage = new HashMap<>();
            of.forEach((label, value) -> {
                Map<?, ?> v = (Map<?, ?>) value;
                Language language = Language.fromLabel(String.valueOf(label)).orElseThrow();
                String title = String.valueOf(v.get("title"));
                List<String> paragraphs = ((List<?>) v.get("paragraphs")).stream().map(p -> String.valueOf(p).strip()).toList();
                boolean draft = title.contains(DRAFT_MARK) || paragraphs.stream().anyMatch(p -> p.contains(DRAFT_MARK));
                if (draft && !allowDraft) {
                    throw new IllegalStateException("The legal text «" + document + "» is a sample marked " + DRAFT_MARK
                            + " (D6): cannot start in this environment");
                }
                byLanguage.put(language, new Text(document, String.valueOf(d.get("version")), draft, language, title, paragraphs));
            });
            r.put(document, byLanguage);
        }
        return new ConfiguredLegalTexts(r);
    }

    @Override
    public Optional<Text> read(String document, Language language) {
        Map<Language, Text> of = texts.get(document);
        return of == null ? Optional.empty() : language.chain().stream().map(of::get).filter(java.util.Objects::nonNull).findFirst();
    }
}
