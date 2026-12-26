package app.mikraal.activities.api;

/** Package 11. What is waiting to leave by push and email. The module runs it periodically. */
public interface NotificationQueue {

    /** A pass over every group: sends what is due and returns how many deliveries it handled. */
    int deliver();

    /** Deletes what finished long ago and the phones nobody uses any more. Returns how many rows went. */
    int purge();
}
