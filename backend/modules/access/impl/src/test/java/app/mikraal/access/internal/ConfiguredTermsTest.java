package app.mikraal.access.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

/** D6: with sample legal texts (DRAFT) the backend does not start unless allowed (local and tests only). */
class ConfiguredTermsTest {

    @Test
    void a_draft_does_not_start_unless_allowed() {
        assertThatThrownBy(() -> ConfiguredTerms.of("DRAFT-2026-12", "https://x", "https://y", false))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("DRAFT");
        assertThatThrownBy(() -> ConfiguredTerms.of("draft-2", "https://x", "https://y", false))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void an_allowed_draft_is_marked_as_such_and_published_ones_are_not() {
        assertThat(ConfiguredTerms.of("DRAFT-2026-12", "https://x", "https://y", true).current().draft()).isTrue();
        assertThat(ConfiguredTerms.of("2027-01", "https://x", "https://y", false).current().draft()).isFalse();
    }
}
