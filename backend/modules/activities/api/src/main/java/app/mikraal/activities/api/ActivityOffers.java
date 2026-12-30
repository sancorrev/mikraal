package app.mikraal.activities.api;

/** Package 12. The places offered from a waiting list that nobody accepted in time. It runs by itself every little while. */
public interface ActivityOffers {

    /** Expires them and offers each place to the next, group by group. Returns how many expired. */
    int expire();
}
