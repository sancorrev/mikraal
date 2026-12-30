package app.mikraal.activities.internal;

import static app.mikraal.activities.api.ActivitySignups.ACCEPTED;
import static app.mikraal.activities.api.ActivitySignups.PLACE_OFFERED;

import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.pending.PendingProvider;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Package 12. For the family home (package 09), what is left to sign of an activity: what the kraal signed up on the spot,
 * what changed after being signed, and the place that is offered. Only to whoever can sign it.
 */
class ActivitiesPendingProvider implements PendingProvider {

    private static final String SCREEN = "activity";

    private final ModuleDb db;
    private final ActivityData activities;
    private final SignupData signups;
    private final ActivityFollowers followers;
    private final Groups info;
    private final Clock clock;

    ActivitiesPendingProvider(ModuleDb db, ActivityData activities, SignupData signups, ActivityFollowers followers, Groups info, Clock clock) {
        this.db = db;
        this.activities = activities;
        this.signups = signups;
        this.followers = followers;
        this.info = info;
        this.clock = clock;
    }

    @Override
    public String key() {
        return "activities";
    }

    /** On the most used screen: with nothing left to sign in the group, a single query and no question to the permissions. */
    @Override
    public Snapshot snapshot() {
        if (CurrentContext.tenantId().isEmpty()) {
            return Snapshot.empty();
        }
        Instant now = clock.instant();
        // A day of margin for any time zone; the exact one is looked at only if there is something.
        LocalDate around = LocalDate.ofInstant(now, ZoneOffset.UTC).minusDays(1);
        if (!db.tx().readOnly(() -> signups.anyToAnswer(around))) {
            return Snapshot.empty();
        }
        ActivityFollowers.Follower me = followers.me();
        Map<UUID, NoticeAudiences.Mine> mine = me.members().stream().filter(m -> me.canSign().contains(m.id()))
                .collect(Collectors.toMap(NoticeAudiences.Mine::id, Function.identity()));
        if (mine.isEmpty()) {
            return Snapshot.empty();
        }
        ZoneId zone = info.timeZone(CurrentContext.tenantRequired()).orElseThrow();
        return db.tx().readOnly(() -> {
            List<SignupData.Row> rows = signups.toAnswer(mine.keySet(), around);
            Map<UUID, ActivityData.Row> of = rows.stream().map(SignupData.Row::activityId).distinct()
                    .map(id -> activities.find(id, false).orElseThrow()).collect(Collectors.toMap(ActivityData.Row::id, Function.identity()));
            return new Snapshot(rows.stream().filter(s -> isLeft(s, of.get(s.activityId()), zone, now))
                    .map(s -> pending(s, of.get(s.activityId()), mine.get(s.memberId()), zone)).toList(), List.of());
        });
    }

    private static boolean isLeft(SignupData.Row s, ActivityData.Row a, ZoneId zone, Instant now) {
        return PLACE_OFFERED.equals(s.status()) ? now.isBefore(s.offeredUntil()) : SignupData.toSign(s, a, zone, now);
    }

    /** With the last day it can be answered. */
    private static Pending pending(SignupData.Row s, ActivityData.Row a, NoticeAudiences.Mine m, ZoneId zone) {
        boolean offered = PLACE_OFFERED.equals(s.status());
        boolean again = ACCEPTED.equals(s.status());
        String kind = offered ? "activity-place-offered" : again ? "activity-to-sign-again" : "activity-to-sign";
        LocalDate deadline = offered ? LocalDate.ofInstant(s.offeredUntil(), zone)
                : again ? a.content().dates().startDate() : a.content().dates().endDate();
        // Of what changed after being signed, there is no saying since when without going through its versions.
        Instant since = offered ? s.updatedAt() : again ? null : s.createdAt();
        return new Pending(kind, new Member(m.id(), m.name(), m.isMe()), new Reference(a.id(), a.content().title()), deadline, false, false,
                since, SIGN, new Target(SCREEN, a.id()));
    }
}
