package app.mikraal.activities.internal;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.Notices;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ICalendarTest {

    private static final UUID ID = UUID.fromString("019af232-b2f1-7a01-8a11-1a2b3c4d5e01");
    private static final LocalDate DAY = LocalDate.of(2027, 1, 16);
    private static final Instant NOW = Instant.parse("2026-12-30T10:00:00Z");

    private static String write(String title, String place, String status, Activities.Dates dates) {
        return ICalendar.write("Grupo; de prueba", new Activities.Calendar(ZoneId.of("Europe/Madrid"),
                List.of(new Activities.CalendarActivity(ID, 3, "outing", status, title, false,
                        List.of(new Notices.Section(ID, "Tropa Inventada", "troop")), dates, place,
                        new Activities.CalendarSignUp(true, null),
                        List.of(new Activities.CalendarMember(new Notices.Member(ID, "Nombre Inventado", false), true, "accepted", "signed"))))), NOW);
    }

    private static String unfolded(String s) {
        return s.replace("\r\n ", "");
    }

    @Test
    void every_line_ends_in_crlf_and_nobody_is_named() {
        String s = write("Salida", "Sierra", "published", new Activities.Dates(DAY, LocalTime.of(10, 0), DAY, LocalTime.of(18, 30)));
        assertThat(s).startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n").endsWith("END:VCALENDAR\r\n");
        assertThat(s.replace("\r\n", "")).doesNotContain("\n").doesNotContain("\r");
        assertThat(s).contains("UID:" + ID + "@mikraal\r\n", "SEQUENCE:3\r\n", "DTSTAMP:20261230T100000Z\r\n", "DTSTART:20270116T090000Z\r\n",
                "DTEND:20270116T173000Z\r\n", "STATUS:CONFIRMED\r\n", "X-WR-CALNAME:Grupo\\; de prueba\r\n")
                .doesNotContain("Inventad");
    }

    @Test
    void whole_days_end_the_day_after() {
        assertThat(write("Campamento", null, "cancelled", new Activities.Dates(DAY, null, DAY.plusDays(2), null)))
                .contains("DTSTART;VALUE=DATE:20270116\r\n", "DTEND;VALUE=DATE:20270119\r\n", "STATUS:CANCELLED\r\n").doesNotContain("LOCATION");
    }

    @Test
    void on_a_single_day_without_its_end_only_the_start_is_told() {
        assertThat(write("Salida", null, "published", new Activities.Dates(DAY, LocalTime.of(10, 0), DAY, null)))
                .contains("DTSTART:20270116T090000Z").doesNotContain("DTEND");
    }

    @Test
    void text_cannot_add_properties() {
        String s = write("Uno, dos; tres\\\r\nATTENDEE:x", null, "published", new Activities.Dates(DAY, null, DAY, null));
        assertThat(s).contains("SUMMARY:Uno\\, dos\\; tres\\\\\\nATTENDEE:x\r\n").doesNotContain("\r\nATTENDEE");
    }

    @Test
    void long_lines_are_folded_without_splitting_a_character() {
        String title = "ñ😀".repeat(20);
        String s = write(title, null, "published", new Activities.Dates(DAY, null, DAY, null));
        for (String line : s.split("\r\n")) {
            assertThat(line.getBytes(StandardCharsets.UTF_8).length).isLessThanOrEqualTo(75);
        }
        assertThat(unfolded(s)).contains("SUMMARY:" + title + "\r\n");
        assertThat(new String(s.getBytes(StandardCharsets.UTF_8), StandardCharsets.UTF_8)).isEqualTo(s);
    }
}
