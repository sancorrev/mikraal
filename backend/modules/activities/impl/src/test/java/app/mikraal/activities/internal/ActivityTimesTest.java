package app.mikraal.activities.internal;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.Activities.Dates;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

class ActivityTimesTest {

    private static final ZoneId MADRID = ZoneId.of("Europe/Madrid");
    private static final ZoneId CANARY = ZoneId.of("Atlantic/Canary");
    private static final LocalDate DAY = LocalDate.of(2027, 7, 10);

    private static Dates timed(String start, String end) {
        return new Dates(DAY, start == null ? null : LocalTime.parse(start), DAY, end == null ? null : LocalTime.parse(end));
    }

    @Test
    void it_starts_and_ends_by_the_groups_clock() {
        assertThat(ActivityTimes.start(timed("10:00", "12:00"), MADRID)).isEqualTo(Instant.parse("2027-07-10T08:00:00Z"));
        assertThat(ActivityTimes.start(timed("10:00", "12:00"), CANARY)).isEqualTo(Instant.parse("2027-07-10T09:00:00Z"));
        assertThat(ActivityTimes.end(timed("10:00", "12:00"), MADRID)).isEqualTo(Instant.parse("2027-07-10T10:00:00Z"));
    }

    @Test
    void without_times_it_takes_the_whole_days() {
        assertThat(ActivityTimes.start(timed(null, null), MADRID)).isEqualTo(Instant.parse("2027-07-09T22:00:00Z"));
        assertThat(ActivityTimes.end(timed(null, null), MADRID)).isEqualTo(Instant.parse("2027-07-10T22:00:00Z"));
        assertThat(ActivityTimes.end(timed("10:00", null), MADRID)).isEqualTo(Instant.parse("2027-07-10T22:00:00Z"));
    }

    @Test
    void an_hour_the_clock_skips_is_an_hour_later() {
        Dates spring = new Dates(LocalDate.of(2027, 3, 28), LocalTime.of(2, 30), LocalDate.of(2027, 3, 28), null);
        assertThat(ActivityTimes.start(spring, MADRID)).isEqualTo(Instant.parse("2027-03-28T01:30:00Z"));
    }

    @Test
    void the_last_day_to_sign_up_is_included_and_ends_an_hour_later_in_the_canary_islands() {
        LocalDate until = LocalDate.of(2027, 7, 1);
        Instant midnightInMadrid = Instant.parse("2027-07-01T22:00:00Z");
        assertThat(ActivityTimes.deadlinePassed(until, MADRID, midnightInMadrid.minusSeconds(1))).isFalse();
        assertThat(ActivityTimes.deadlinePassed(until, MADRID, midnightInMadrid)).isTrue();
        assertThat(ActivityTimes.deadlinePassed(until, CANARY, midnightInMadrid)).isFalse();
        assertThat(ActivityTimes.deadlinePassed(null, MADRID, midnightInMadrid)).isFalse();
    }

    @Test
    void the_reason_it_is_closed_goes_from_the_most_final_to_the_least() {
        LocalDate until = LocalDate.of(2027, 7, 1);
        Dates d = timed("10:00", "12:00");
        Instant during = Instant.parse("2027-07-10T09:00:00Z");
        assertThat(ActivityTimes.closed(Activities.CANCELLED, d, until, MADRID, during)).isEqualTo("cancelled");
        assertThat(ActivityTimes.closed(Activities.PUBLISHED, d, until, MADRID, during)).isEqualTo("started");
        assertThat(ActivityTimes.closed(Activities.PUBLISHED, d, until, MADRID, Instant.parse("2027-07-05T09:00:00Z"))).isEqualTo("deadline-passed");
        assertThat(ActivityTimes.closed(Activities.PUBLISHED, d, until, MADRID, Instant.parse("2027-06-05T09:00:00Z"))).isNull();
    }
}
