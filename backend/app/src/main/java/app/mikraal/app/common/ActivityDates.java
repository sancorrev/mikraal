package app.mikraal.app.common;

import app.mikraal.activities.api.Activities;
import app.mikraal.platform.errors.BusinessError;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

/** Package 12. When an activity is, by the group's clock, the same in both APIs. */
public record ActivityDates(LocalDate startDate, String startTime, LocalDate endDate, String endTime) {

    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");

    public static ActivityDates of(Activities.Dates d) {
        return new ActivityDates(d.startDate(), text(d.startTime()), d.endDate(), text(d.endTime()));
    }

    public Activities.Dates read() {
        return new Activities.Dates(startDate, time("startTime", startTime), endDate, time("endTime", endTime));
    }

    private static String text(LocalTime time) {
        return time == null ? null : TIME.format(time);
    }

    private static LocalTime time(String field, String value) {
        try {
            return value == null ? null : LocalTime.parse(value, TIME);
        } catch (DateTimeException e) {
            throw new BusinessError("invalid-request", 400, Map.of("fields", List.of(field)));
        }
    }
}
