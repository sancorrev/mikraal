package app.mikraal.groups.api;

/**
 * Package 10, third part. What happens by date and nobody has to press: the planned round whose renewal was opened
 * becomes the open one on its first day, and a withdrawal takes effect after its last day; both in the group's time
 * zone. The module runs it periodically; idempotent.
 */
public interface RoundTurnover {

    /** @param rounds groups that moved to their new round @param withdrawals withdrawals that took effect */
    record Result(int rounds, int withdrawals) {
    }

    /** Walks every group; a group that fails does not stop the rest. */
    Result review();
}
