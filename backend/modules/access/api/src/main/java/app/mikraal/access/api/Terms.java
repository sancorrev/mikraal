package app.mikraal.access.api;

/** Current version of the terms. The texts are samples, marked DRAFT, until a professional writes them (D6). */
public interface Terms {

    record Current(String version, boolean draft, String termsUrl, String privacyUrl) {
    }

    Current current();
}
