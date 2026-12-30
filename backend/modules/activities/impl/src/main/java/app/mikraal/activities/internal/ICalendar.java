package app.mikraal.activities.internal;

import app.mikraal.activities.api.Activities;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

/**
 * Package 12. A family's calendar as an iCalendar file (RFC 5545). Only what an activity is, when, where and whether it was
 * cancelled: never who it is for nor the name of anyone.
 */
final class ICalendar {

    private static final DateTimeFormatter DAY = DateTimeFormatter.BASIC_ISO_DATE;
    private static final DateTimeFormatter MOMENT = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC);
    private static final int LINE_OCTETS = 75;
    private static final String EOL = "\r\n";

    private final StringBuilder out = new StringBuilder();

    private ICalendar() {
    }

    /** @param name what whoever adds it sees it called */
    static String write(String name, Activities.Calendar calendar, Instant now) {
        ICalendar c = new ICalendar();
        c.line("BEGIN", "VCALENDAR");
        c.line("VERSION", "2.0");
        c.line("PRODID", "-//mikraal//family calendar//ES");
        c.line("CALSCALE", "GREGORIAN");
        c.line("METHOD", "PUBLISH");
        c.line("X-WR-CALNAME", text(name));
        c.line("REFRESH-INTERVAL;VALUE=DURATION", "PT6H");
        c.line("X-PUBLISHED-TTL", "PT6H");
        calendar.activities().forEach(a -> c.event(a, calendar.timeZone(), now));
        c.line("END", "VCALENDAR");
        return c.out.toString();
    }

    private void event(Activities.CalendarActivity a, ZoneId zone, Instant now) {
        line("BEGIN", "VEVENT");
        line("UID", a.id() + "@mikraal");
        line("DTSTAMP", MOMENT.format(now));
        line("SEQUENCE", String.valueOf(a.version()));
        Activities.Dates d = a.dates();
        if (d.startTime() == null) {
            day("DTSTART", d.startDate());
            // The day after the last one: the end is not included.
            day("DTEND", d.endDate().plusDays(1));
        } else {
            line("DTSTART", MOMENT.format(ActivityTimes.start(d, zone)));
            // Of one on a single day without its end, only when it starts is known.
            if (d.endTime() != null || !d.endDate().equals(d.startDate())) {
                line("DTEND", MOMENT.format(ActivityTimes.end(d, zone)));
            }
        }
        line("SUMMARY", text(a.title()));
        if (a.place() != null) {
            line("LOCATION", text(a.place()));
        }
        line("STATUS", Activities.CANCELLED.equals(a.status()) ? "CANCELLED" : "CONFIRMED");
        line("END", "VEVENT");
    }

    private void day(String name, LocalDate day) {
        line(name + ";VALUE=DATE", DAY.format(day));
    }

    private static String text(String s) {
        return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r\n", "\\n").replace("\n", "\\n").replace("\r", "");
    }

    /** Folded so that no line passes 75 octets, without splitting a character. */
    private void line(String name, String value) {
        int octets = 0;
        for (int codePoint : (name + ":" + value).codePoints().toArray()) {
            String character = Character.toString(codePoint);
            int size = character.getBytes(StandardCharsets.UTF_8).length;
            if (octets + size > LINE_OCTETS) {
                out.append(EOL).append(' ');
                octets = 1;
            }
            out.append(character);
            octets += size;
        }
        out.append(EOL);
    }
}
