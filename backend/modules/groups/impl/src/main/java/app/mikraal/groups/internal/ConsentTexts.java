package app.mikraal.groups.internal;

import app.mikraal.groups.api.DocumentReview;
import app.mikraal.platform.errors.BusinessError;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.SafeConstructor;

/**
 * Package 06. The texts to read and sign shipped with the backend, and the rules for any text the group publishes.
 * The sample texts are not legal texts (D6): they carry the word BORRADOR, and while any is left the backend does not
 * start unless drafts are explicitly allowed (only locally and in tests). Production points the property
 * {@code mikraal.groups.consents.samples} to the reviewed texts. In production a text with BORRADOR cannot be
 * published either.
 */
final class ConsentTexts {

    static final String DRAFT_MARK = "BORRADOR";
    static final List<String> LANGUAGES = java.util.Collections.unmodifiableList(new ArrayList<>(List.of("es-ES", "ca-ES", "ca-ES-valencia", "eu-ES")));
    static final int MAX_LENGTH = 50000;

    /** A shipped text: the type it belongs to and its wordings per language. */
    record Sample(String key, String name, String explanation, String answerKind, List<DocumentReview.Wordings> texts) {
    }

    /** Package 07: the declaration signed when sending the health record, identified by its version. */
    record HealthDeclaration(String version, List<DocumentReview.Wordings> texts) {
    }

    private final Map<String, Sample> samples;
    private final HealthDeclaration healthDeclaration;
    private final ActivityAuthorizationTemplate activityAuthorization;
    private final boolean allowDraft;

    private ConsentTexts(Map<String, Sample> samples, HealthDeclaration healthDeclaration,
                         ActivityAuthorizationTemplate activityAuthorization, boolean allowDraft) {
        this.samples = samples;
        this.healthDeclaration = healthDeclaration;
        this.activityAuthorization = activityAuthorization;
        this.allowDraft = allowDraft;
    }

    /** Fails to start if a shipped text is a draft and drafts are not allowed. */
    static ConsentTexts load(InputStream yaml, boolean allowDraft) {
        Map<String, Sample> r = new LinkedHashMap<>();
        Map<String, Object> root = new Yaml(new SafeConstructor(new LoaderOptions())).load(yaml);
        for (Object o : list(root.get("consents"))) {
            Map<?, ?> c = (Map<?, ?>) o;
            List<DocumentReview.Wordings> texts = wordings((Map<?, ?>) c.get("texts"));
            Sample s = new Sample(String.valueOf(c.get("key")), String.valueOf(c.get("name")), String.valueOf(c.get("explanation")),
                    String.valueOf(c.get("answer_kind")), texts);
            if (!allowDraft && isDraft(s.texts())) {
                throw new IllegalStateException("The text «" + s.key() + "» is a sample marked " + DRAFT_MARK
                        + " (D6): cannot start in this environment");
            }
            r.put(s.key(), s);
        }
        HealthDeclaration declaration = null;
        if (root.get("health_declaration") instanceof Map<?, ?> d) {
            declaration = new HealthDeclaration(String.valueOf(d.get("version")), wordings((Map<?, ?>) d.get("texts")));
            boolean complete = declaration.texts().stream().anyMatch(w -> "es-ES".equals(w.language())
                    && w.guardian() != null && w.adult() != null && w.onBehalf() != null);
            if (!complete || declaration.version().length() > 40) {
                throw new IllegalStateException("The health declaration needs a version and the three Spanish wordings");
            }
            if (!allowDraft && isDraft(declaration.texts())) {
                throw new IllegalStateException("The health declaration is a sample marked " + DRAFT_MARK
                        + " (D6): cannot start in this environment");
            }
        } else {
            throw new IllegalStateException("The texts to sign have no health_declaration (package 07)");
        }
        ActivityAuthorizationTemplate authorization = new ActivityAuthorizationTemplate(
                root.get("activity_authorization") instanceof Map<?, ?> a ? wordings((Map<?, ?>) a.get("texts")) : List.of());
        if (!allowDraft && isDraft(authorization.texts())) {
            throw new IllegalStateException("The authorization of an activity is a sample marked " + DRAFT_MARK
                    + " (D6): cannot start in this environment");
        }
        return new ConsentTexts(r, declaration, authorization, allowDraft);
    }

    private static List<DocumentReview.Wordings> wordings(Map<?, ?> byLanguage) {
        List<DocumentReview.Wordings> texts = new ArrayList<>();
        for (String l : LANGUAGES) {
            Map<?, ?> w = byLanguage == null ? null : (Map<?, ?>) byLanguage.get(l);
            if (w != null) {
                texts.add(new DocumentReview.Wordings(l, text(w.get("guardian")), text(w.get("adult")), text(w.get("on-behalf"))));
            }
        }
        return texts;
    }

    /** Package 12. */
    ActivityAuthorizationTemplate activityAuthorization() {
        return activityAuthorization;
    }

    HealthDeclaration healthDeclaration() {
        return healthDeclaration;
    }

    /** The declaration's wording in the language or its fallback (Valencian, Catalan, Spanish): language and text. */
    Map.Entry<String, String> healthDeclaration(app.mikraal.platform.language.Language language, String wording) {
        for (app.mikraal.platform.language.Language l : language.chain()) {
            for (DocumentReview.Wordings w : healthDeclaration.texts()) {
                String t = w.language().equals(l.label()) ? pick(w, wording) : null;
                if (t != null) {
                    return Map.entry(w.language(), t);
                }
            }
        }
        throw new IllegalStateException("No Spanish wording of the health declaration");
    }

    /** The wording exactly as served for that language, without fallback. */
    Optional<String> healthDeclarationWording(String language, String wording) {
        return healthDeclaration.texts().stream().filter(w -> w.language().equals(language)).findFirst()
                .map(w -> pick(w, wording));
    }

    private static String pick(DocumentReview.Wordings w, String wording) {
        return switch (wording) {
            case "guardian" -> w.guardian();
            case "adult" -> w.adult();
            case "on-behalf" -> w.onBehalf();
            default -> null;
        };
    }

    static ConsentTexts load(org.springframework.core.io.Resource resource, boolean allowDraft) {
        try (InputStream in = resource.getInputStream()) {
            return load(in, allowDraft);
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read the texts to sign: " + resource.getDescription(), e);
        }
    }

    Optional<Sample> sample(String key) {
        return Optional.ofNullable(samples.get(key));
    }

    boolean allowDraft() {
        return allowDraft;
    }

    static boolean isDraft(List<DocumentReview.Wordings> texts) {
        return texts.stream().flatMap(w -> java.util.stream.Stream.of(w.guardian(), w.adult(), w.onBehalf()))
                .anyMatch(t -> t != null && t.toUpperCase(Locale.ROOT).contains(DRAFT_MARK));
    }

    /**
     * Checks a version before publishing it: known languages, once each; Spanish always; the guardian wording always,
     * and the adult and on-behalf wordings when the type reaches adult members. Returns the texts trimmed of nothing:
     * what is stored is exactly what will be shown and fingerprinted.
     */
    void validate(List<DocumentReview.Wordings> texts, boolean reachesAdults) {
        if (texts == null || texts.isEmpty() || texts.size() > LANGUAGES.size() || texts.stream().anyMatch(java.util.Objects::isNull)) {
            throw new BusinessError("invalid-request", 400);
        }
        Set<String> seen = new HashSet<>();
        List<String> missing = new ArrayList<>();
        for (DocumentReview.Wordings w : texts) {
            if (!LANGUAGES.contains(w.language()) || !seen.add(w.language())
                    || bad(w.guardian()) || bad(w.adult()) || bad(w.onBehalf())) {
                throw new BusinessError("invalid-request", 400);
            }
            if (w.guardian() == null) {
                missing.add(w.language() + ".guardian");
            }
            if (reachesAdults && w.adult() == null) {
                missing.add(w.language() + ".adult");
            }
            if (reachesAdults && w.onBehalf() == null) {
                missing.add(w.language() + ".onBehalf");
            }
        }
        if (!seen.contains("es-ES")) {
            missing.add(0, "es-ES");
        }
        if (!missing.isEmpty()) {
            throw new BusinessError("wording-missing", 400, Map.of("fields", missing));
        }
        if (!allowDraft && isDraft(texts)) {
            throw new BusinessError("draft-text-not-allowed", 400);
        }
    }

    private static boolean bad(String t) {
        return t != null && (t.isBlank() || t.length() > MAX_LENGTH);
    }

    private static String text(Object o) {
        return o == null ? null : o.toString();
    }

    private static List<?> list(Object o) {
        return o instanceof List<?> l ? l : List.of();
    }
}
