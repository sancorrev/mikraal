package app.mikraal.activities.internal;

import static app.mikraal.activities.api.ActivitySignups.ACCEPTED;
import static app.mikraal.activities.api.ActivitySignups.AUTHORIZATION_PENDING;
import static app.mikraal.activities.api.ActivitySignups.CANCELLED;
import static app.mikraal.activities.api.ActivitySignups.EXPIRED;
import static app.mikraal.activities.api.ActivitySignups.PLACE_OFFERED;

import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.ActivitySignups;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Package 12. Every step of a signup, with who took it: who gets a place, who waits for one and to whom it goes when it is
 * free. Always inside a transaction with the group set; whoever changes something has locked the activity's row before, so
 * two never take the same place.
 */
class SignupBook {

    /** Whoever takes a step: a family or somebody of the kraal, with their account, or mikraal by itself. */
    record Actor(String kind, UUID account) {
        static final Actor SYSTEM = new Actor("system", null);

        static Actor family(UUID account) {
            return new Actor(ActivitySignups.FAMILY, account);
        }

        static Actor kraal(UUID account) {
            return new Actor(ActivitySignups.KRAAL, account);
        }
    }

    static final String BY_FAMILY = "family";
    static final String ACTIVITY_CANCELLED = "activity-cancelled";
    static final String MEMBER_WITHDRAWN = "member-withdrawn";

    private final ModuleDb db;
    private final SignupData data;
    private final ActivityNews news;
    private final Outbox outbox;
    private final Clock clock;

    SignupBook(ModuleDb db, SignupData data, ActivityNews news, Outbox outbox, Clock clock) {
        this.db = db;
        this.data = data;
        this.news = news;
        this.outbox = outbox;
        this.clock = clock;
    }

    /**
     * Writes down a new one. False if that id is already taken, in this group or in another.
     *
     * @param signature its version of the authorization, or null if nothing is signed yet
     */
    boolean add(ActivityData.Row a, UUID id, UUID member, String status, Actor actor, Integer signature) {
        ActivitySignupStateMachine.check(null, status);
        Timestamp now = Timestamp.from(clock.instant());
        int created = db.jdbc().sql("""
                insert into activity_signup (id, tenant_id, activity_id, member_id, status, origin, signature_id, authorization_version,
                  created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                .params(id, CurrentContext.tenantRequired(), a.id(), member, status, actor.kind(), signature == null ? null : id, signature,
                        now, now).update();
        if (created == 0) {
            return false;
        }
        step(id, null, status, actor, null);
        if (ACCEPTED.equals(status)) {
            accepted(id, a, member, id);
        } else if (AUTHORIZATION_PENDING.equals(status)) {
            news.toSign(a.id(), id, member);
        }
        return true;
    }

    /** Accepts it with that signature or, if it already was, replaces the one that no longer counts. */
    void sign(SignupData.Row s, ActivityData.Row a, UUID signature, int version, Actor actor) {
        boolean was = ACCEPTED.equals(s.status());
        if (!was) {
            ActivitySignupStateMachine.check(s.status(), ACCEPTED);
        }
        db.jdbc().sql("""
                update activity_signup set status = 'accepted', signature_id = ?, authorization_version = ?, offered_until = null, updated_at = ?
                where id = ?""").params(signature, version, Timestamp.from(clock.instant()), s.id()).update();
        if (!was) {
            step(s.id(), s.status(), ACCEPTED, actor, null);
            accepted(s.id(), a, s.memberId(), signature);
        }
    }

    /** Ends it: cancelled, declined or expired. Whoever charges is told only of those who had a place of theirs. */
    void end(SignupData.Row s, String to, Actor actor, String reason) {
        move(s, to, null, actor, BY_FAMILY.equals(reason) ? null : reason);
        if (ACCEPTED.equals(s.status())) {
            outbox.publish(Event.of("activities.signup-cancelled.v1", Map.of("signupId", s.id().toString(), "activityId", s.activityId().toString(),
                    "memberId", s.memberId().toString(), "reason", reason)));
        }
    }

    /** All the live ones: the group cancelled the activity. */
    void endAll(ActivityData.Row a, Actor actor) {
        data.live(a.id()).forEach(s -> end(s, CANCELLED, actor, ACTIVITY_CANCELLED));
    }

    /** Offers a place to someone who waits, for the hours the activity says and never beyond its start, and tells their family. */
    void offer(SignupData.Row s, ActivityData.Row a, ZoneId zone, Actor actor) {
        offer(List.of(s), a, zone, actor);
    }

    private void offer(List<SignupData.Row> signups, ActivityData.Row a, ZoneId zone, Actor actor) {
        Instant until = clock.instant().plus(Duration.ofHours(a.content().signUp().offerHours()));
        Instant start = ActivityTimes.start(a.content().dates(), zone);
        signups.forEach(s -> move(s, PLACE_OFFERED, until.isBefore(start) ? until : start, actor, null));
        news.offered(signups);
    }

    /**
     * Offers what is free to those who wait, by order of arrival. If the coordination chooses, it waits for it, unless there is
     * no longer a limit. Nothing once it started or was cancelled.
     */
    void fill(ActivityData.Row a, ZoneId zone) {
        Activities.Conditions c = a.content().signUp();
        if (c == null || !Activities.PUBLISHED.equals(a.status()) || ActivityTimes.started(a.content().dates(), zone, clock.instant())
                || (c.places() != null && Activities.BY_COORDINATION.equals(c.waitlist()))) {
            return;
        }
        SignupData.Counts counts = data.counts(a.id());
        Integer free = counts.free(a.content());
        int how = free == null ? counts.waiting() : Math.min(free, counts.waiting());
        if (how > 0) {
            offer(data.waiting(a.id(), how), a, zone, Actor.SYSTEM);
        }
    }

    /** Expires what nobody accepted in time. Returns how many. */
    int expire(ActivityData.Row a) {
        List<SignupData.Row> late = data.lateOffers(a.id());
        late.forEach(s -> end(s, EXPIRED, Actor.SYSTEM, null));
        return late.size();
    }

    private void move(SignupData.Row s, String to, Instant offeredUntil, Actor actor, String reason) {
        ActivitySignupStateMachine.check(s.status(), to);
        db.jdbc().sql("update activity_signup set status = ?, offered_until = ?, updated_at = ? where id = ?")
                .params(to, offeredUntil == null ? null : Timestamp.from(offeredUntil), Timestamp.from(clock.instant()), s.id()).update();
        step(s.id(), s.status(), to, actor, reason);
    }

    private void step(UUID signup, String from, String to, Actor actor, String reason) {
        db.jdbc().sql("""
                insert into activity_signup_transition (id, tenant_id, signup_id, from_status, to_status, actor, actor_account_id, reason, occurred_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                .params(Ids.newId(), CurrentContext.tenantRequired(), signup, from, to, actor.kind(), actor.account(), reason,
                        Timestamp.from(clock.instant())).update();
    }

    private void accepted(UUID signup, ActivityData.Row a, UUID member, UUID signature) {
        outbox.publish(Event.of("activities.signup-accepted.v1", Map.of("signupId", signup.toString(), "activityId", a.id().toString(),
                "memberId", member.toString(), "signatureId", signature.toString(), "priceCents", a.content().signUp().priceCents())));
    }
}
