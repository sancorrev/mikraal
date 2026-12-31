package app.mikraal.access.api;

import java.util.List;
import java.util.Optional;

import app.mikraal.platform.language.Language;

/** Package 14. The legal notice, the privacy policy and the cookies page. Anyone can read them, signed in or not. */
public interface LegalTexts {

    record Text(String document, String version, boolean draft, Language language, String title, List<String> paragraphs) {
    }

    /** In that language or the nearest one there is; empty if there is no such document. */
    Optional<Text> read(String document, Language language);
}
