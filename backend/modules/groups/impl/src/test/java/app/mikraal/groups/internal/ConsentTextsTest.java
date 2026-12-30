package app.mikraal.groups.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.groups.api.ActivityAuthorizations;
import app.mikraal.groups.api.DocumentReview;
import app.mikraal.groups.api.Signatures;
import app.mikraal.platform.errors.BusinessError;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

/** Package 06: the texts to read and sign, the BORRADOR mark and who signs with which wording. */
class ConsentTextsTest {

    static final String REVIEWED = """
            consents:
              - key: group-rules
                name: "Normas"
                explanation: "Texto sintético de prueba"
                answer_kind: acknowledge
                texts:
                  es-ES:
                    guardian: "Texto sintético revisado para el tutor."
                    adult: "Texto sintético revisado para la persona adulta."
                    on-behalf: "Texto sintético revisado en su nombre."
            health_declaration:
              version: "2026-1"
              texts:
                es-ES:
                  guardian: "Declaración sintética del tutor."
                  adult: "Declaración sintética de la persona adulta."
                  on-behalf: "Declaración sintética en su nombre."
                ca-ES:
                  guardian: "Declaració sintètica del tutor."
                  adult: "Declaració sintètica de la persona adulta."
                  on-behalf: "Declaració sintètica en el seu nom."
            activity_authorization:
              texts:
                es-ES:
                  guardian: "Autorizo {activity}: {start} – {end}, {place}."
                  adult: "Voy a {activity}: {start} – {end}, {place}."
                  on-behalf: "Irá a {activity}: {start} – {end}, {place}."
                ca-ES:
                  guardian: "Autoritzo {activity}: {start} – {end}, {place}."
                  adult: "Vaig a {activity}: {start} – {end}, {place}."
                  on-behalf: "Anirà a {activity}: {start} – {end}, {place}."
            """;

    @Test
    void the_shipped_samples_are_drafts_and_stop_the_start_unless_drafts_are_allowed() {
        ClassPathResource samples = new ClassPathResource("legal/consents/samples.yaml");
        assertThatThrownBy(() -> ConsentTexts.load(samples, false))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("BORRADOR");
        ConsentTexts local = ConsentTexts.load(samples, true);
        assertThat(local.sample("image-rights")).isPresent();
        assertThat(local.sample("image-rights").get().answerKind()).isEqualTo(Signatures.YES_NO);
        assertThat(local.sample("group-rules").get().answerKind()).isEqualTo(Signatures.ACKNOWLEDGE);
        // Only Spanish: no translation is invented.
        assertThat(local.sample("image-rights").get().texts()).extracting(DocumentReview.Wordings::language).containsExactly("es-ES");
    }

    @Test
    void reviewed_texts_load_and_a_draft_cannot_be_published_outside_local() {
        ConsentTexts production = ConsentTexts.load(new ByteArrayInputStream(REVIEWED.getBytes(StandardCharsets.UTF_8)), false);
        assertThat(production.sample("group-rules")).isPresent();
        production.validate(List.of(new DocumentReview.Wordings("es-ES", "Texto", null, null)), false);
        assertThatThrownBy(() -> production.validate(List.of(new DocumentReview.Wordings("es-ES", "BORRADOR texto", null, null)), false))
                .isInstanceOfSatisfying(BusinessError.class, e -> assertThat(e.code()).isEqualTo("draft-text-not-allowed"));
    }

    @Test
    void spanish_and_every_wording_for_adults_are_required() {
        ConsentTexts texts = ConsentTexts.load(new ByteArrayInputStream(REVIEWED.getBytes(StandardCharsets.UTF_8)), true);
        assertThatThrownBy(() -> texts.validate(List.of(new DocumentReview.Wordings("ca-ES", "Text", "Text", "Text")), false))
                .isInstanceOfSatisfying(BusinessError.class, e -> {
                    assertThat(e.code()).isEqualTo("wording-missing");
                    assertThat(e.details().get("fields")).isEqualTo(List.of("es-ES"));
                });
        assertThatThrownBy(() -> texts.validate(List.of(new DocumentReview.Wordings("es-ES", "Texto", null, null)), true))
                .isInstanceOfSatisfying(BusinessError.class, e ->
                        assertThat(e.details().get("fields")).isEqualTo(List.of("es-ES.adult", "es-ES.onBehalf")));
        assertThatThrownBy(() -> texts.validate(List.of(new DocumentReview.Wordings("es-ES", "Texto", null, null),
                new DocumentReview.Wordings("es-ES", "Otro", null, null)), false))
                .isInstanceOfSatisfying(BusinessError.class, e -> assertThat(e.code()).isEqualTo("invalid-request"));
        assertThatThrownBy(() -> texts.validate(List.of(new DocumentReview.Wordings("fr-FR", "Texte", null, null)), false))
                .isInstanceOfSatisfying(BusinessError.class, e -> assertThat(e.code()).isEqualTo("invalid-request"));
        texts.validate(List.of(new DocumentReview.Wordings("es-ES", "Texto", "Texto", "Texto"),
                new DocumentReview.Wordings("eu-ES", "Testua", "Testua", "Testua")), true);
    }

    @Test
    void the_wording_follows_who_signs_and_a_guardian_text_is_accepted_for_whoever_just_turned_18() {
        assertThat(SignaturesJdbc.wordingFor(Signatures.GUARDIAN)).isEqualTo(Signatures.GUARDIAN);
        assertThat(SignaturesJdbc.wordingFor(Signatures.HOLDER)).isEqualTo(Signatures.ADULT);
        assertThat(SignaturesJdbc.wordingFor(Signatures.ON_BEHALF)).isEqualTo(Signatures.ON_BEHALF);
        assertThat(SignaturesJdbc.fits(Signatures.ON_BEHALF, Signatures.GUARDIAN)).isTrue();
        assertThat(SignaturesJdbc.fits(Signatures.GUARDIAN, Signatures.ON_BEHALF)).isFalse();
        assertThat(SignaturesJdbc.fits(Signatures.HOLDER, Signatures.GUARDIAN)).isFalse();
        assertThat(SignaturesJdbc.fits(Signatures.GUARDIAN, Signatures.ADULT)).isFalse();
    }

    @Test
    void consents_are_answered_yes_or_no_and_rules_only_signed() {
        assertThat(SignaturesJdbc.answer(Signatures.YES_NO, "no")).isEqualTo(Signatures.NO);
        assertThat(SignaturesJdbc.answer(Signatures.ACKNOWLEDGE, null)).isEqualTo(Signatures.SIGNED);
        assertThatThrownBy(() -> SignaturesJdbc.answer(Signatures.YES_NO, null)).isInstanceOf(BusinessError.class);
        assertThatThrownBy(() -> SignaturesJdbc.answer(Signatures.YES_NO, "signed")).isInstanceOf(BusinessError.class);
        assertThatThrownBy(() -> SignaturesJdbc.answer(Signatures.ACKNOWLEDGE, "yes")).isInstanceOf(BusinessError.class);
    }

    @Test
    void the_health_declaration_is_served_in_the_language_or_its_fallback_and_is_required() {
        ConsentTexts texts = ConsentTexts.load(new ByteArrayInputStream(REVIEWED.getBytes(StandardCharsets.UTF_8)), false);
        assertThat(texts.healthDeclaration().version()).isEqualTo("2026-1");
        assertThat(texts.healthDeclaration(app.mikraal.platform.language.Language.CA_ES_VALENCIA, "adult"))
                .isEqualTo(java.util.Map.entry("ca-ES", "Declaració sintètica de la persona adulta."));
        assertThat(texts.healthDeclaration(app.mikraal.platform.language.Language.EU_ES, "on-behalf"))
                .isEqualTo(java.util.Map.entry("es-ES", "Declaración sintética en su nombre."));
        assertThat(texts.healthDeclarationWording("ca-ES", "guardian")).contains("Declaració sintètica del tutor.");
        assertThat(texts.healthDeclarationWording("eu-ES", "guardian")).isEmpty();

        String without = REVIEWED.substring(0, REVIEWED.indexOf("health_declaration:"))
                + REVIEWED.substring(REVIEWED.indexOf("activity_authorization:"));
        assertThatThrownBy(() -> ConsentTexts.load(new ByteArrayInputStream(without.getBytes(StandardCharsets.UTF_8)), true))
                .isInstanceOf(IllegalStateException.class);
        String draft = REVIEWED.replace("Declaración sintética del tutor.", "BORRADOR. Declaración del tutor.");
        assertThatThrownBy(() -> ConsentTexts.load(new ByteArrayInputStream(draft.getBytes(StandardCharsets.UTF_8)), false))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("health declaration");
        assertThat(ConsentTexts.load(new ByteArrayInputStream(draft.getBytes(StandardCharsets.UTF_8)), true)
                .healthDeclaration().version()).isEqualTo("2026-1");
    }

    static ConsentTexts load(String yaml, boolean allowDraft) {
        return ConsentTexts.load(new ByteArrayInputStream(yaml.getBytes(StandardCharsets.UTF_8)), allowDraft);
    }

    @Test
    void the_authorization_of_an_activity_is_written_from_its_template_in_each_language() {
        List<DocumentReview.Wordings> texts = load(REVIEWED, false).activityAuthorization().write(new ActivityAuthorizations.Terms(
                "Salida {place} $1", LocalDate.of(2027, 3, 20), LocalTime.of(9, 5), LocalDate.of(2027, 3, 21), null, "El {activity}",
                "Se bañarán en el río."));
        assertThat(texts).extracting(DocumentReview.Wordings::language).containsExactly("es-ES", "ca-ES");
        // What the activity says is never read as part of the template.
        assertThat(texts.get(0).guardian()).isEqualTo(
                "Autorizo Salida {place} $1: 20 de marzo de 2027, 09:05 – 21 de marzo de 2027, El {activity}.\n\nSe bañarán en el río.");
        assertThat(texts.get(1).onBehalf()).startsWith("Anirà a Salida").contains("març").contains("2027, 09:05");
    }

    @Test
    void the_template_of_the_authorization_is_required_complete_and_reviewed() {
        String without = REVIEWED.substring(0, REVIEWED.indexOf("activity_authorization:"));
        assertThatThrownBy(() -> load(without, true)).isInstanceOf(IllegalStateException.class).hasMessageContaining("authorization");
        assertThatThrownBy(() -> load(REVIEWED.replace("Voy a {activity}: {start} – {end}, {place}.", "Voy a {activity}: {start}, {place}."), true))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("{end}");
        String draft = REVIEWED.replace("Autorizo {activity}", "BORRADOR. Autorizo {activity}");
        assertThatThrownBy(() -> load(draft, false)).isInstanceOf(IllegalStateException.class).hasMessageContaining("BORRADOR");
        assertThat(load(draft, true).activityAuthorization().texts()).hasSize(2);
    }
}
