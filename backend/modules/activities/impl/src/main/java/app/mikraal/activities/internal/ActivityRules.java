package app.mikraal.activities.internal;

import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.Activities.Conditions;
import app.mikraal.activities.api.Activities.Content;
import app.mikraal.activities.api.Activities.Dates;
import app.mikraal.activities.api.Activities.Instalment;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;

/** Package 12. What the content of an activity has to keep to. What is wrong is told by the names of its fields. */
final class ActivityRules {

    static final int DEFAULT_OFFER_HOURS = 48;
    private static final int MAX_INSTALMENTS = 12;
    private static final Set<String> TYPES = Set.of(Activities.MEETING, Activities.OUTING, Activities.CAMP, Activities.GENERAL,
            Activities.COUNCIL);
    private static final Set<String> WAITLISTS = Set.of(Activities.BY_ARRIVAL, Activities.BY_COORDINATION);

    /** What the authorization says of an activity. {@code details} can be null. */
    record Authorized(String title, Dates dates, String place, String details) {
        static Authorized of(Content c) {
            return new Authorized(c.title(), c.dates(), c.place(), c.signUp().authorizationDetails());
        }
    }

    private ActivityRules() {
    }

    static BusinessError invalid(List<String> fields) {
        return new BusinessError("invalid-request", 400, Map.of("fields", fields));
    }

    /**
     * The content on its own, without looking at the calendar. Returns it as it is stored, with its default values.
     *
     * @param exist whether those sections are all of the group
     */
    static Content checked(Content c, Predicate<Collection<UUID>> exist) {
        List<String> wrong = new ArrayList<>();
        if (c.type() == null || !TYPES.contains(c.type())) {
            wrong.add("type");
        }
        String title = required(line(c.title(), 120, "title", wrong), "title", wrong);
        String description = text(c.description(), 4000, "description", wrong);
        String whatToBring = text(c.whatToBring(), 2000, "whatToBring", wrong);
        String place = line(c.place(), 200, "place", wrong);
        List<UUID> sections = c.sectionIds() == null ? List.of() : c.sectionIds();
        if (sections.stream().anyMatch(Objects::isNull) || new HashSet<>(sections).size() != sections.size()
                || c.allSections() != sections.isEmpty() || !exist.test(sections)) {
            wrong.add("sectionIds");
        }
        dates(c.dates(), wrong);
        Conditions signUp = c.signUp() == null ? null : checked(c.signUp(), c.dates(), wrong);
        if (signUp != null && Activities.COUNCIL.equals(c.type())) {
            wrong.add("signUp");
        }
        // The authorization names it.
        if (signUp != null) {
            required(place, "place", wrong);
        }
        if (!wrong.isEmpty()) {
            throw invalid(wrong);
        }
        return new Content(c.type(), title, description, whatToBring, c.allSections(), List.copyOf(sections), c.dates(), place, signUp);
    }

    /** Only what the authorization says, with the limits it has when the activity is saved. */
    static Authorized checked(Authorized a) {
        List<String> wrong = new ArrayList<>();
        String title = required(line(a.title(), 120, "title", wrong), "title", wrong);
        dates(a.dates(), wrong);
        String place = required(line(a.place(), 200, "place", wrong), "place", wrong);
        String details = text(a.details(), 2000, "authorizationDetails", wrong);
        if (!wrong.isEmpty()) {
            throw invalid(wrong);
        }
        return new Authorized(title, a.dates(), place, details);
    }

    private static String required(String s, String field, List<String> wrong) {
        if (s == null && !wrong.contains(field)) {
            wrong.add(field);
        }
        return s;
    }

    private static void dates(Dates d, List<String> wrong) {
        if (d == null || d.startDate() == null) {
            wrong.add("startDate");
        }
        if (d == null || d.endDate() == null || (d.startDate() != null && d.endDate().isBefore(d.startDate()))) {
            wrong.add("endDate");
        }
        if (d != null && d.endTime() != null && (d.startTime() == null
                || (d.startDate() != null && d.startDate().equals(d.endDate()) && !d.endTime().isAfter(d.startTime())))) {
            wrong.add("endTime");
        }
    }

    private static Conditions checked(Conditions s, Dates dates, List<String> wrong) {
        if (s.until() != null && dates != null && dates.startDate() != null && s.until().isAfter(dates.startDate())) {
            wrong.add("until");
        }
        int price = s.priceCents() == null ? 0 : s.priceCents();
        if (price < 0 || price > 1_000_000) {
            wrong.add("priceCents");
        }
        List<Instalment> instalments = s.instalments() == null ? List.of() : s.instalments();
        if (!instalments.isEmpty() && !addUp(instalments, price, dates)) {
            wrong.add("instalments");
        }
        if (s.places() != null && (s.places() < 1 || s.places() > 1000)) {
            wrong.add("places");
        }
        String waitlist = s.waitlist() == null ? Activities.BY_ARRIVAL : s.waitlist();
        if (!WAITLISTS.contains(waitlist)) {
            wrong.add("waitlist");
        }
        int hours = s.offerHours() == null ? DEFAULT_OFFER_HOURS : s.offerHours();
        if (hours < 12 || hours > 168) {
            wrong.add("offerHours");
        }
        return new Conditions(s.until(), price, instalments, s.places(), waitlist, hours,
                text(s.authorizationDetails(), 2000, "authorizationDetails", wrong));
    }

    /** One after the other, up to a year after it ends, and the price between all of them. */
    private static boolean addUp(List<Instalment> all, int price, Dates dates) {
        if (all.size() < 2 || all.size() > MAX_INSTALMENTS || all.stream().anyMatch(i -> i == null || i.dueDate() == null || i.amountCents() < 1)) {
            return false;
        }
        for (int i = 1; i < all.size(); i++) {
            if (!all.get(i).dueDate().isAfter(all.get(i - 1).dueDate())) {
                return false;
            }
        }
        return all.stream().mapToLong(Instalment::amountCents).sum() == price
                && (dates == null || dates.endDate() == null || !all.getLast().dueDate().isAfter(dates.endDate().plusYears(1)));
    }

    /** What the calendar does not let: an activity that already ended, or sign-ups that nobody could make. */
    static List<String> late(Content c, ZoneId zone, Instant now) {
        List<String> r = new ArrayList<>();
        if (ActivityTimes.finished(c.dates(), zone, now)) {
            r.add("endDate");
        }
        if (c.signUp() != null) {
            if (ActivityTimes.started(c.dates(), zone, now)) {
                r.add("startDate");
            }
            if (ActivityTimes.deadlinePassed(c.signUp().until(), zone, now)) {
                r.add("until");
            }
            if (c.signUp().instalments().stream().anyMatch(i -> i.dueDate().isBefore(LocalDate.ofInstant(now, zone)))) {
                r.add("instalments");
            }
        }
        return r;
    }

    /** What the families were already told when it was published. It can start taking sign-ups, not stop. */
    static List<String> fixed(Content before, Content after) {
        List<String> r = new ArrayList<>();
        if (!before.type().equals(after.type())) {
            r.add("type");
        }
        if (!Set.copyOf(before.sectionIds()).equals(Set.copyOf(after.sectionIds()))) {
            r.add("sectionIds");
        }
        if (before.signUp() != null && after.signUp() == null) {
            r.add("signUp");
        }
        return r;
    }

    /** Whether what a family authorizes is still the same: the title only names it. */
    static boolean sameAuthorized(Authorized before, Authorized after) {
        return before.dates().equals(after.dates()) && before.place().equals(after.place())
                && Objects.equals(before.details(), after.details());
    }

    private static String line(String s, int max, String field, List<String> wrong) {
        String r = text(s, max, field, wrong);
        if (r != null && r.chars().anyMatch(Character::isISOControl) && !wrong.contains(field)) {
            wrong.add(field);
        }
        return r;
    }

    private static String text(String s, int max, String field, List<String> wrong) {
        String r = s == null || s.isBlank() ? null : s.strip();
        if (r != null && (r.length() > max || r.indexOf('\0') >= 0)) {
            wrong.add(field);
        }
        return r;
    }
}
