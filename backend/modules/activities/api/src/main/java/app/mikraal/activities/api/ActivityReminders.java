package app.mikraal.activities.api;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Package 12. «Recordar a 3 familias»: whoever manages an activity reminds the families that still have to sign its
 * authorization. Once a day per account, and what leaves names nobody.
 */
public interface ActivityReminders {

    /**
     * @param families       those a reminder would reach now: with something to sign and not reminded yet today
     * @param lastRemindedAt null if nobody was, while it is remembered
     */
    record Reminder(int families, Instant lastRemindedAt) {
    }

    /** Accounts. */
    record Result(int reminded, int alreadyRemindedToday) {
    }

    /** Empty for whoever does not manage it, and once it is cancelled or over. */
    Optional<Reminder> of(UUID activityId);

    Result remind(UUID activityId);
}
