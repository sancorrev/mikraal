package app.mikraal.activities.internal;

import app.mikraal.access.api.Forbidden;
import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.ActivityReminders;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/** Package 12. Whom to remind is worked out from the signups; that it is once a day, by the queue's key. */
class ActivityRemindersJdbc implements ActivityReminders {

    private final ModuleDb db;
    private final ActivityData data;
    private final SignupData signups;
    private final ActivityWorkers workers;
    private final ActivityNews news;
    private final NoticeAudiences groups;
    private final Groups info;
    private final Clock clock;

    ActivityRemindersJdbc(ModuleDb db, ActivityData data, SignupData signups, ActivityWorkers workers, ActivityNews news,
                          NoticeAudiences groups, Groups info, Clock clock) {
        this.db = db;
        this.data = data;
        this.signups = signups;
        this.workers = workers;
        this.news = news;
        this.groups = groups;
        this.info = info;
        this.clock = clock;
    }

    private ZoneId zone() {
        return info.timeZone(CurrentContext.tenantRequired()).orElseThrow();
    }

    private LocalDate today(ZoneId zone) {
        return LocalDate.ofInstant(clock.instant(), zone);
    }

    /** One the account sees, published and with signups. */
    private ActivityData.Row seen(ActivityWorkers.Worker w, UUID id) {
        return data.find(id, false).filter(a -> w.sees(a) && a.content().signUp() != null && a.publishedAt() != null)
                .orElseThrow(() -> new BusinessError("not-found", 404));
    }

    @Override
    public Optional<Reminder> of(UUID activityId) {
        ActivityWorkers.Worker w = workers.me();
        ZoneId zone = zone();
        return db.tx().readOnly(() -> {
            ActivityData.Row a = seen(w, activityId);
            if (!w.manages(a) || Activities.CANCELLED.equals(a.status()) || finished(a, zone)) {
                return Optional.empty();
            }
            ActivityNews.Reminded reminded = news.reminded(activityId, today(zone));
            return Optional.of(new Reminder(families(toSign(a, zone), reminded.today()), reminded.last()));
        });
    }

    @Override
    public Result remind(UUID activityId) {
        ActivityWorkers.Worker w = workers.me();
        ZoneId zone = zone();
        return db.tx().inGroup(() -> {
            ActivityData.Row a = seen(w, activityId);
            if (!w.manages(a)) {
                throw new Forbidden();
            }
            if (Activities.CANCELLED.equals(a.status())) {
                throw ActivityStateMachine.cancelled();
            }
            if (finished(a, zone)) {
                throw new BusinessError("activity-finished", 409);
            }
            NoticeAudiences.Reach to = groups.reachOf(toSign(a, zone));
            int reminded = news.remind(activityId, today(zone), to.membersByAccount());
            return new Result(reminded, to.membersByAccount().size() - reminded);
        });
    }

    private boolean finished(ActivityData.Row a, ZoneId zone) {
        return ActivityTimes.finished(a.content().dates(), zone, clock.instant());
    }

    private List<UUID> toSign(ActivityData.Row a, ZoneId zone) {
        Instant now = clock.instant();
        return signups.live(a.id()).stream().filter(s -> SignupData.toSign(s, a, zone, now)).map(SignupData.Row::memberId).toList();
    }

    /** Those with somebody who was not reminded today. */
    private int families(List<UUID> members, Set<UUID> remindedToday) {
        NoticeAudiences.Reach all = groups.reachOf(members);
        if (remindedToday.isEmpty()) {
            return all.families();
        }
        Set<UUID> left = new HashSet<>();
        all.membersByAccount().forEach((account, of) -> {
            if (!remindedToday.contains(account)) {
                left.addAll(of);
            }
        });
        return groups.reachOf(left).families();
    }
}
