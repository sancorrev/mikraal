package app.mikraal.groups.internal;

import app.mikraal.groups.api.ActivityAuthorizations.Terms;
import app.mikraal.groups.api.DocumentReview;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Package 12. The group's template for the authorization of an activity. What the activity says is only put in its place,
 * never read as part of the template.
 */
record ActivityAuthorizationTemplate(List<DocumentReview.Wordings> texts) {

    private static final List<String> PLACES = List.of("activity", "start", "end", "place");
    private static final Pattern PLACE = Pattern.compile("\\{(" + String.join("|", PLACES) + ")}");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");

    ActivityAuthorizationTemplate {
        if (texts.stream().noneMatch(w -> "es-ES".equals(w.language()))) {
            throw new IllegalStateException("The authorization of an activity needs its Spanish wordings (package 12)");
        }
        for (DocumentReview.Wordings w : texts) {
            for (String body : new String[] {w.guardian(), w.adult(), w.onBehalf()}) {
                for (String place : PLACES) {
                    if (body == null || !body.contains("{" + place + "}")) {
                        throw new IllegalStateException("The authorization of an activity needs its three wordings in " + w.language()
                                + ", each with {" + place + "} (package 12)");
                    }
                }
            }
        }
    }

    List<DocumentReview.Wordings> write(Terms t) {
        List<DocumentReview.Wordings> r = new ArrayList<>();
        for (DocumentReview.Wordings w : texts) {
            Locale locale = Locale.forLanguageTag(w.language());
            Map<String, String> values = Map.of("activity", t.title(), "start", when(t.startDate(), t.startTime(), locale),
                    "end", when(t.endDate(), t.endTime(), locale), "place", t.place());
            r.add(new DocumentReview.Wordings(w.language(), fill(w.guardian(), values, t.details()), fill(w.adult(), values, t.details()),
                    fill(w.onBehalf(), values, t.details())));
        }
        return r;
    }

    private static String fill(String body, Map<String, String> values, String details) {
        String filled = PLACE.matcher(body.strip()).replaceAll(m -> Matcher.quoteReplacement(values.get(m.group(1))));
        return details == null ? filled : filled + "\n\n" + details;
    }

    private static String when(LocalDate day, LocalTime time, Locale locale) {
        String date = DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG).withLocale(locale).format(day);
        return time == null ? date : date + ", " + TIME.format(time);
    }
}
