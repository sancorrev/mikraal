package app.mikraal.groups.api;

/**
 * Package 03. System process that publishes {@code groups.member-came-of-age.v1} once per member who
 * turns 18 (their group's time). It runs on its own every hour; exposed for tests and for running it by hand.
 */
public interface ComingOfAgeReview {

    /** Returns how many events it published. Idempotent. */
    int review();
}
