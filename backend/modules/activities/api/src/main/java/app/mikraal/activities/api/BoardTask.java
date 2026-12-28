package app.mikraal.activities.api;

/** Package 11. What the board does on its own, group by group. The module runs it periodically. */
public interface BoardTask {

    /** Publishes what was scheduled for now and sends the reminders of today. Returns how many of both. */
    int run();

    /** Deletes the uploads that no announcement has after a day. Returns how many. */
    int purgeUploads();
}
