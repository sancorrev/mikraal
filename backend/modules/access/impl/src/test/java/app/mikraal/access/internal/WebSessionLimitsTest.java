package app.mikraal.access.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.access.internal.OidcWebSessions.Limits;
import java.time.Duration;
import org.junit.jupiter.api.Test;

/** S192: how recently the person has to have identified themselves at the provider to open a session in a web. */
class WebSessionLimitsTest {

    static final Duration TWO_MINUTES = Duration.ofMinutes(2);

    static Limits limits(int signInMinutes) {
        return new Limits(Duration.ofHours(2), Duration.ofHours(10), Duration.ofMinutes(signInMinutes));
    }

    @Test
    void with_zero_only_what_was_done_after_setting_off_counts() {
        assertThat(limits(0).allows(Duration.ZERO, TWO_MINUTES)).isTrue();
        assertThat(limits(0).allows(TWO_MINUTES.plusSeconds(1), TWO_MINUTES)).isTrue();
        assertThat(limits(0).allows(TWO_MINUTES.plusSeconds(2), TWO_MINUTES)).isFalse();
        assertThat(limits(0).allows(Duration.ofDays(29), TWO_MINUTES)).isFalse();
    }

    @Test
    void with_a_margin_what_was_done_a_little_before_counts_too() {
        assertThat(limits(30).allows(Duration.ofMinutes(32), TWO_MINUTES)).isTrue();
        assertThat(limits(30).allows(Duration.ofMinutes(33), TWO_MINUTES)).isFalse();
    }

    @Test
    void a_session_without_limits_cannot_be_configured() {
        assertThatThrownBy(() -> new Limits(Duration.ZERO, Duration.ofHours(1), Duration.ZERO)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new Limits(Duration.ofHours(1), Duration.ZERO, Duration.ZERO)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> limits(-1)).isInstanceOf(IllegalArgumentException.class);
    }
}
