package app.mikraal.activities.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import org.junit.jupiter.api.Test;

class QuietHoursTest {

    static final ZoneId MADRID = ZoneId.of("Europe/Madrid");
    static final ZoneId CANARY = ZoneId.of("Atlantic/Canary");
    static final QuietHours NIGHT = QuietHours.parse("22:00-08:00").orElseThrow();

    static Instant at(String local, ZoneId zone) {
        return LocalDateTime.parse(local).atZone(zone).toInstant();
    }

    @Test
    void from_ten_at_night_included_until_eight_not_included() {
        assertThat(NIGHT.until(at("2027-01-15T21:59:59", MADRID), MADRID)).isEmpty();
        assertThat(NIGHT.until(at("2027-01-15T22:00:00", MADRID), MADRID)).contains(at("2027-01-16T08:00:00", MADRID));
        assertThat(NIGHT.until(at("2027-01-16T00:00:00", MADRID), MADRID)).contains(at("2027-01-16T08:00:00", MADRID));
        assertThat(NIGHT.until(at("2027-01-16T07:59:59", MADRID), MADRID)).contains(at("2027-01-16T08:00:00", MADRID));
        assertThat(NIGHT.until(at("2027-01-16T08:00:00", MADRID), MADRID)).isEmpty();
    }

    @Test
    void the_same_instant_can_be_quiet_in_madrid_and_not_in_the_canary_islands() {
        Instant evening = at("2027-01-15T22:30:00", MADRID);
        assertThat(NIGHT.until(evening, MADRID)).isPresent();
        assertThat(NIGHT.until(evening, CANARY)).isEmpty();
        Instant morning = at("2027-01-16T08:30:00", MADRID);
        assertThat(NIGHT.until(morning, MADRID)).isEmpty();
        assertThat(NIGHT.until(morning, CANARY)).contains(at("2027-01-16T08:00:00", CANARY));
    }

    @Test
    void the_nights_the_clock_changes_still_end_at_eight() {
        for (ZoneId zone : new ZoneId[] {MADRID, CANARY}) {
            Instant spring = at("2027-03-27T22:00:00", zone);
            assertThat(NIGHT.until(spring, zone)).contains(at("2027-03-28T08:00:00", zone))
                    .contains(spring.plus(Duration.ofHours(9)));
            Instant autumn = at("2027-10-30T22:00:00", zone);
            assertThat(NIGHT.until(autumn, zone)).contains(at("2027-10-31T08:00:00", zone))
                    .contains(autumn.plus(Duration.ofHours(11)));
        }
    }

    @Test
    void other_hours_and_none() {
        QuietHours siesta = QuietHours.parse("14:00-16:00").orElseThrow();
        assertThat(siesta.until(at("2027-01-15T15:00:00", MADRID), MADRID)).contains(at("2027-01-15T16:00:00", MADRID));
        assertThat(siesta.until(at("2027-01-15T23:00:00", MADRID), MADRID)).isEmpty();
        assertThat(QuietHours.parse("off")).isEmpty();
        assertThatThrownBy(() -> QuietHours.parse("22:00")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> QuietHours.parse("22-8")).isInstanceOf(DateTimeParseException.class);
    }
}
