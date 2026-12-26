package app.mikraal.activities.internal;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Optional;

/**
 * Package 11. The hours in which nothing automatic leaves, by the group's clock: from {@code from} (included) to
 * {@code to} (not included). Computed on local time, so the night the clock changes still ends at the same hour.
 */
record QuietHours(LocalTime from, LocalTime to) {

    static final String OFF = "off";

    /** {@code 22:00-08:00}, or {@code off}. */
    static Optional<QuietHours> parse(String s) {
        if (OFF.equals(s)) {
            return Optional.empty();
        }
        String[] p = s.split("-");
        if (p.length != 2) {
            throw new IllegalArgumentException("Quiet hours must be HH:mm-HH:mm or off");
        }
        return Optional.of(new QuietHours(LocalTime.parse(p[0]), LocalTime.parse(p[1])));
    }

    /** When it can leave, if not now. */
    Optional<Instant> until(Instant now, ZoneId zone) {
        ZonedDateTime local = now.atZone(zone);
        LocalTime t = local.toLocalTime();
        boolean overnight = from.isAfter(to);
        boolean quiet = overnight ? !t.isBefore(from) || t.isBefore(to) : !t.isBefore(from) && t.isBefore(to);
        if (!quiet) {
            return Optional.empty();
        }
        boolean tomorrow = overnight && !t.isBefore(from);
        return Optional.of(local.toLocalDate().plusDays(tomorrow ? 1 : 0).atTime(to).atZone(zone).toInstant());
    }
}
