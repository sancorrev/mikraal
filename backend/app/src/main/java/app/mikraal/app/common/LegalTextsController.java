package app.mikraal.app.common;

import java.util.List;

import app.mikraal.access.api.LegalTexts;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.language.Language;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/** Package 14. The legal notice, the privacy policy and the cookies page, without signing in. */
@RestController
class LegalTextsController {

    record LegalText(String document, String version, boolean draft, String language, String title, List<String> paragraphs) {
    }

    private final LegalTexts texts;

    LegalTextsController(LegalTexts texts) {
        this.texts = texts;
    }

    @GetMapping(path = "/v1/legal-texts/{document}", produces = "application/json")
    LegalText read(@PathVariable String document) {
        return texts.read(document, Language.current())
                .map(t -> new LegalText(t.document(), t.version(), t.draft(), t.language().label(), t.title(), t.paragraphs()))
                .orElseThrow(() -> new BusinessError("not-found", 404));
    }
}
