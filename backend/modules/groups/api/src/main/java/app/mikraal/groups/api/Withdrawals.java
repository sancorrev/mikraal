package app.mikraal.groups.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Package 10, third part. The secretary or the group coordination handles a member's withdrawal: the membership ends
 * after the last day, with no history deleted. The family only says that it does not continue ({@link Renewals});
 * it never withdraws anybody. The group is the session's active group; permissions are checked here.
 */
public interface Withdrawals {

    /** @param lastDay last day in the group, included, in the group's time zone */
    record NewWithdrawal(UUID id, LocalDate lastDay) {
    }

    /** @param effective whether the last day has passed and the membership has ended */
    record Withdrawal(UUID id, UUID memberId, LocalDate lastDay, boolean effective, Families.Section section,
                      Instant registeredAt, Rounds.Person registeredBy) {
    }

    /** Idempotent by id. When it takes effect now, the kraal's permissions are already closed on return. */
    Withdrawal withdraw(UUID memberId, NewWithdrawal withdrawal);
}
