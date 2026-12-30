package app.mikraal.activities.internal;

import static app.mikraal.activities.api.ActivitySignups.AUTHORIZATION_PENDING;
import static app.mikraal.activities.api.ActivitySignups.PLACE_OFFERED;

import app.mikraal.activities.api.Activities;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.CurrentContext;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Predicate;

/**
 * Package 12. Whether what was queued about an activity is still worth telling, and whether it can wait for the morning.
 * Always inside a transaction with the group set.
 */
class ActivityRelevance {

    /** What is told with less than this left is told too late. */
    private static final Duration MARGIN = Duration.ofHours(4);

    private final ActivityData activities;
    private final SignupData signups;
    private final NoticeAudiences groups;
    private final Groups info;
    private final Clock clock;

    ActivityRelevance(ActivityData activities, SignupData signups, NoticeAudiences groups, Groups info, Clock clock) {
        this.activities = activities;
        this.signups = signups;
        this.groups = groups;
        this.info = info;
        this.clock = clock;
    }

    private ZoneId zone() {
        return info.timeZone(CurrentContext.tenantRequired()).orElseThrow();
    }

    /** @param members those of the account whose notices it still receives */
    boolean holds(Template template, UUID activity, Collection<UUID> members) {
        return activities.find(activity, false).filter(a -> {
            ZoneId zone = zone();
            Instant now = clock.instant();
            boolean published = Activities.PUBLISHED.equals(a.status());
            boolean finished = ActivityTimes.finished(a.content().dates(), zone, now);
            return switch (template) {
                case ACTIVITY_PUBLISHED -> a.content().signUp() != null
                        && ActivityTimes.closed(a.status(), a.content().dates(), a.content().signUp().until(), zone, now) == null
                        && someoneToSignUp(a, members);
                case ACTIVITY_CHANGED -> published && !finished
                        && (a.content().signUp() == null ? isFor(a, members) : anyLive(a, members, s -> true));
                case ACTIVITY_CANCELLED -> Activities.CANCELLED.equals(a.status()) && !finished;
                case ACTIVITY_PLACE_OFFERED -> published
                        && anyLive(a, members, s -> PLACE_OFFERED.equals(s.status()) && now.isBefore(s.offeredUntil()));
                case ACTIVITY_TO_SIGN -> published
                        && anyLive(a, members, s -> AUTHORIZATION_PENDING.equals(s.status()) && SignupData.inTime(s, a, zone, now));
                case ACTIVITY_REMINDER -> published && anyLive(a, members, s -> SignupData.toSign(s, a, zone, now));
                default -> throw new IllegalArgumentException("Not about an activity");
            };
        }).isPresent();
    }

    /** Whether telling it then would be too late: it goes out now, at whatever hour. */
    boolean cannotWait(Template template, UUID activity, Collection<UUID> members, Instant until) {
        Instant tooLate = until.plus(MARGIN);
        return switch (template) {
            case ACTIVITY_CHANGED, ACTIVITY_CANCELLED -> activities.find(activity, false)
                    .filter(a -> ActivityTimes.start(a.content().dates(), zone()).isBefore(tooLate)).isPresent();
            case ACTIVITY_PLACE_OFFERED -> activities.find(activity, false)
                    .filter(a -> anyLive(a, members, s -> s.offeredUntil() != null && s.offeredUntil().isBefore(tooLate))).isPresent();
            default -> false;
        };
    }

    private boolean anyLive(ActivityData.Row a, Collection<UUID> members, Predicate<SignupData.Row> which) {
        SignupData.Current current = signups.current(List.of(a.id()), members);
        return members.stream().map(m -> current.live(a.id(), m)).filter(Objects::nonNull).anyMatch(which);
    }

    private boolean isFor(ActivityData.Row a, Collection<UUID> members) {
        return groups.sectionsOf(members).values().stream().anyMatch(a::isFor);
    }

    /** The family may have signed them up before being told. */
    private boolean someoneToSignUp(ActivityData.Row a, Collection<UUID> members) {
        SignupData.Current current = signups.current(List.of(a.id()), members);
        return groups.sectionsOf(members).entrySet().stream().anyMatch(e -> a.isFor(e.getValue()) && current.live(a.id(), e.getKey()) == null);
    }
}
