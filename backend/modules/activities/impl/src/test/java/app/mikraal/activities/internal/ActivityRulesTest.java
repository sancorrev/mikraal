package app.mikraal.activities.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

import app.mikraal.activities.api.Activities.Conditions;
import app.mikraal.activities.api.Activities.Content;
import app.mikraal.activities.api.Activities.Dates;
import app.mikraal.platform.errors.BusinessError;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ActivityRulesTest {

    private static final UUID TROOP = UUID.fromString("019af232-b2f1-7a01-8a11-1a2b3c4d5e01");
    private static final Dates DATES = new Dates(LocalDate.of(2027, 7, 10), LocalTime.of(10, 0), LocalDate.of(2027, 7, 10), LocalTime.of(12, 0));
    private static final Conditions FREE = new Conditions(null, null, null, null, null, null, null);

    private static Content content(String type, String title, List<UUID> sections, Dates dates, String place, Conditions signUp) {
        return new Content(type, title, " ", null, sections.isEmpty(), sections, dates, place, signUp);
    }

    private static List<Object> wrong(Content c, boolean exist) {
        return List.copyOf((List<?>) catchThrowableOfType(BusinessError.class, () -> ActivityRules.checked(c, s -> exist)).details().get("fields"));
    }

    @Test
    void what_is_not_given_takes_its_default_value() {
        Content c = ActivityRules.checked(content("outing", "  Salida ", List.of(TROOP), DATES, "Sierra", FREE), s -> true);
        assertThat(c.title()).isEqualTo("Salida");
        assertThat(c.description()).isNull();
        assertThat(c.signUp()).isEqualTo(new Conditions(null, 0, List.of(), null, "arrival", 48, null));
        assertThat(ActivityRules.checked(c, s -> true)).as("Checking it again changes nothing").isEqualTo(c);
    }

    @Test
    void everything_wrong_is_told_at_once_and_each_field_once() {
        assertThat(wrong(content("party", "a\nb".repeat(60), List.of(TROOP, TROOP), new Dates(null, null, null, LocalTime.NOON), null,
                new Conditions(null, -1, null, 0, "luck", 6, "x".repeat(2001))), true))
                .containsExactlyInAnyOrder("type", "title", "sectionIds", "startDate", "endDate", "endTime", "priceCents", "places", "waitlist",
                        "offerHours", "authorizationDetails", "place");
    }

    @Test
    void a_council_takes_no_signups_and_an_unknown_section_is_refused() {
        assertThat(wrong(content("council", "Consejo", List.of(), DATES, "Local", FREE), true)).containsExactly("signUp");
        assertThat(wrong(content("meeting", "Reunión", List.of(TROOP), DATES, null, null), false)).containsExactly("sectionIds");
    }

    @Test
    void only_what_the_family_authorizes_has_to_be_signed_again() {
        assertThat(signsAgain(content("outing", "Otra", List.of(), DATES, "Sierra", new Conditions(null, 500, null, 3, null, null, null)))).isFalse();
        assertThat(signsAgain(content("outing", "Salida", List.of(), DATES, "Playa", FREE))).isTrue();
        assertThat(signsAgain(content("outing", "Salida", List.of(), DATES, "Sierra", new Conditions(null, null, null, null, null, null, "Con baño"))))
                .isTrue();
    }

    private static boolean signsAgain(Content after) {
        Content before = ActivityRules.checked(content("outing", "Salida", List.of(), DATES, "Sierra", FREE), s -> true);
        return !ActivityRules.sameAuthorized(ActivityRules.Authorized.of(before), ActivityRules.Authorized.of(ActivityRules.checked(after, s -> true)));
    }

    @Test
    void what_the_authorization_says_has_the_same_limits_before_saving_it() {
        ActivityRules.Authorized a = ActivityRules.checked(new ActivityRules.Authorized(" Salida ", DATES, " Sierra ", "  "));
        assertThat(a).isEqualTo(new ActivityRules.Authorized("Salida", DATES, "Sierra", null));
        assertThat(catchThrowableOfType(BusinessError.class, () -> ActivityRules.checked(new ActivityRules.Authorized(null, null, "x".repeat(201),
                "x".repeat(2001)))).details().get("fields")).isEqualTo(List.of("title", "startDate", "endDate", "place", "authorizationDetails"));
    }
}
