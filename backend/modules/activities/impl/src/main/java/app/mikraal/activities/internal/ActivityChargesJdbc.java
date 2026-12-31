package app.mikraal.activities.internal;

import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.ActivityCharges;
import app.mikraal.activities.api.ActivitySignups;
import app.mikraal.platform.db.ModuleDb;
import java.util.Optional;
import java.util.UUID;

/** Package 13. What an activity charges, and to whom. */
class ActivityChargesJdbc implements ActivityCharges {

    private final ModuleDb db;
    private final ActivityData activities;
    private final SignupData signups;

    ActivityChargesJdbc(ModuleDb db, ActivityData activities, SignupData signups) {
        this.db = db;
        this.activities = activities;
        this.signups = signups;
    }

    @Override
    public Optional<Charge> charge(UUID activityId) {
        return db.tx().inGroup(() -> activities.find(activityId, false)
                .filter(a -> a.content().signUp() != null && Activities.PUBLISHED.equals(a.status()))
                .map(a -> new Charge(a.id(), a.content().title(), a.content().signUp().priceCents(), a.content().signUp().instalments(),
                        a.content().signUp().until(),
                        a.content().dates().startDate(), signups.live(a.id()).stream()
                        .filter(s -> ActivitySignups.ACCEPTED.equals(s.status())).map(s -> new Signup(s.id(), s.memberId())).toList())));
    }
}
