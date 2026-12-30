package app.mikraal.activities.internal;

import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.Activities.Dates;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;

/**
 * Package 12. When an activity starts, ends and stops taking sign-ups, by the group's clock. A time the clock skips is taken
 * an hour later, and one it repeats, the first time.
 */
final class ActivityTimes {

    private ActivityTimes() {
    }

    static Instant start(Dates d, ZoneId zone) {
        return d.startTime() == null ? startOf(d.startDate(), zone) : at(d.startDate(), d.startTime(), zone);
    }

    /** Without a time, when its last day is over. */
    static Instant end(Dates d, ZoneId zone) {
        return d.endTime() == null ? startOf(d.endDate().plusDays(1), zone) : at(d.endDate(), d.endTime(), zone);
    }

    static boolean started(Dates d, ZoneId zone, Instant now) {
        return !now.isBefore(start(d, zone));
    }

    static boolean finished(Dates d, ZoneId zone, Instant now) {
        return !now.isBefore(end(d, zone));
    }

    /** Whether the last day to sign up, included, is over. */
    static boolean deadlinePassed(LocalDate until, ZoneId zone, Instant now) {
        return until != null && LocalDate.ofInstant(now, zone).isAfter(until);
    }

    /** Why it is no longer time to sign up; null if it still is. */
    static String closed(String status, Dates d, LocalDate until, ZoneId zone, Instant now) {
        if (Activities.CANCELLED.equals(status)) {
            return Activities.CLOSED_CANCELLED;
        }
        if (started(d, zone, now)) {
            return Activities.CLOSED_STARTED;
        }
        return deadlinePassed(until, zone, now) ? Activities.CLOSED_DEADLINE : null;
    }

    private static Instant startOf(LocalDate day, ZoneId zone) {
        return day.atStartOfDay(zone).toInstant();
    }

    private static Instant at(LocalDate day, LocalTime time, ZoneId zone) {
        return day.atTime(time).atZone(zone).toInstant();
    }
}
