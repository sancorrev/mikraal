package app.mikraal.activities.internal;

/**
 * Package 11. What a person can choose the channels of, and what is told together when several arrive at once. The
 * reminders of something pending can be silenced; the news of one's own request cannot, only by which channel.
 */
enum Topic {
    NOTICES("notices", false),
    RESOLUTIONS("resolutions", false),
    REQUESTS("requests", false),
    REMINDERS("reminders", true),
    MEMBERSHIP("membership", false),
    /** What waits for the section's coordination: by email and without preferences. Not a type of the family's API. */
    REVIEW(null, false),
    /** That the group's mailbox needs attention. On its own, so that it is never lost among what waits for a review. */
    MAILBOX(null, false),
    /** That the account the families transfer to changed (package 13). */
    ACCOUNT(null, false);

    private final String type;
    private final boolean canSilence;

    Topic(String type, boolean canSilence) {
        this.type = type;
        this.canSilence = canSilence;
    }

    /** As the API names it; null if it has no preferences. */
    String type() {
        return type;
    }

    boolean canSilence() {
        return canSilence;
    }
}
