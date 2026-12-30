package app.mikraal.activities.internal;

import app.mikraal.activities.api.Activities;
import app.mikraal.groups.api.NoticeAudiences;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Package 12. What an activity makes worth telling, queued in the same transaction as its cause: if one is undone, so is
 * the other. Only ids; whether it is still true is looked at when it leaves ({@link ActivityRelevance}). A council is the
 * kraal's and is never told.
 */
class ActivityNews {

    /** @param last null if nobody was, or it is no longer kept */
    record Reminded(Instant last, Set<UUID> today) {
    }

    private final NotificationsJdbc notifications;
    private final NoticeAudiences groups;

    ActivityNews(NotificationsJdbc notifications, NoticeAudiences groups) {
        this.notifications = notifications;
        this.groups = groups;
    }

    /** To everyone it calls, if there is something to answer. What takes no signups is in the calendar, and that is enough. */
    void published(ActivityData.Row a) {
        if (a.content().signUp() != null) {
            tell(Template.ACTIVITY_PUBLISHED, "activity-published/" + a.id(), a.id(), called(a));
        }
    }

    /** Each change is told, and several in a row go together. */
    void changed(ActivityData.Row a, Collection<UUID> signedUp) {
        tell(Template.ACTIVITY_CHANGED, "activity-changed/" + a.id() + "/" + a.version(), a.id(), going(a, signedUp));
    }

    void cancelled(ActivityData.Row a, Collection<UUID> signedUp) {
        tell(Template.ACTIVITY_CANCELLED, "activity-cancelled/" + a.id(), a.id(), going(a, signedUp));
    }

    /** One for each place, with a single look at the families. */
    void offered(Collection<SignupData.Row> signups) {
        Map<UUID, Set<UUID>> families = families(signups.stream().map(SignupData.Row::memberId).toList());
        signups.forEach(s -> tell(Template.ACTIVITY_PLACE_OFFERED, "activity-place-offered/" + s.id(), s.activityId(),
                families.entrySet().stream().filter(f -> f.getValue().contains(s.memberId()))
                        .collect(Collectors.toMap(Map.Entry::getKey, f -> Set.of(s.memberId())))));
    }

    /** The kraal signed them up on the spot, and the family has to authorize it. */
    void toSign(UUID activity, UUID signup, UUID member) {
        tell(Template.ACTIVITY_TO_SIGN, "activity-to-sign/" + signup, activity, families(List.of(member)));
    }

    /** Returns how many accounts are told: whoever already was that day is not. */
    int remind(UUID activity, LocalDate day, Map<UUID, Set<UUID>> to) {
        return tell(Template.ACTIVITY_REMINDER, reminder(activity, day), activity, to);
    }

    Reminded reminded(UUID activity, LocalDate day) {
        return notifications.told(Template.ACTIVITY_REMINDER, activity, reminder(activity, day));
    }

    private static String reminder(UUID activity, LocalDate day) {
        return "activity-reminder/" + activity + "/" + day;
    }

    /** With signups, the families of whoever has one; without them, all those it calls. */
    private Map<UUID, Set<UUID>> going(ActivityData.Row a, Collection<UUID> signedUp) {
        return a.content().signUp() == null ? called(a) : families(signedUp);
    }

    private Map<UUID, Set<UUID>> called(ActivityData.Row a) {
        return Activities.COUNCIL.equals(a.content().type()) ? Map.of()
                : groups.reach(a.content().allSections(), a.content().sectionIds()).membersByAccount();
    }

    private Map<UUID, Set<UUID>> families(Collection<UUID> members) {
        return members.isEmpty() ? Map.of() : groups.reachOf(members).membersByAccount();
    }

    private int tell(Template template, String key, UUID activity, Map<UUID, Set<UUID>> to) {
        return notifications.enqueue(new NotificationsJdbc.Request(template, key, activity, null, to));
    }
}
