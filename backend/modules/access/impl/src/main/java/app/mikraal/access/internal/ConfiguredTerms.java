package app.mikraal.access.internal;

import app.mikraal.access.api.Terms;

/**
 * Current terms from configuration. While the version starts with DRAFT (sample texts,
 * D6), the backend does not start unless explicitly allowed (only locally and in tests).
 */
record ConfiguredTerms(Current current) implements Terms {

    static ConfiguredTerms of(String version, String termsUrl, String privacyUrl, boolean allowDraft) {
        boolean draft = version.toUpperCase(java.util.Locale.ROOT).startsWith("DRAFT");
        if (draft && !allowDraft) {
            throw new IllegalStateException("The terms are a DRAFT (D6): cannot start in this environment");
        }
        return new ConfiguredTerms(new Current(version, draft, termsUrl, privacyUrl));
    }
}
