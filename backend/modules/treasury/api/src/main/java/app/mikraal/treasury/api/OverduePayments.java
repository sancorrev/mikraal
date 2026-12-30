package app.mikraal.treasury.api;

/** Package 13. What the treasury does on its own, once a day in each group's time zone. */
public interface OverduePayments {

    /** Says once that a payment's day passed without a proof, and deletes the files nobody sent. Returns how many it said. */
    int tell();
}
