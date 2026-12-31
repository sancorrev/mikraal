package app.mikraal.treasury.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Package 17. What came in and what was spent in a round. What families pay counts by itself; the rest is written down by whoever
 * handles the money. It does not know what there is in the bank. The permissions are checked here, not in the BFF.
 */
public interface Ledger {

    String EXPENSE = "expense";
    String INCOME = "income";

    record Round(UUID id, String name) {
    }

    /** @param source null for what is asked of one family */
    record SourceTotal(PaymentControl.Source source, int payments, long paidCents, long refundedCents, long otherIncomeCents, long expenseCents) {
        public long resultCents() {
            return paidCents - refundedCents + otherIncomeCents - expenseCents;
        }
    }

    /** @param source what it is of, or null; {@code voidedAt} and {@code voidReason}, null while it counts */
    record Movement(UUID id, String kind, String concept, int amountCents, LocalDate date, PaymentControl.Source source, Instant recordedAt,
                    Instant voidedAt, String voidReason) {
    }

    record View(Round round, List<Round> rounds, long familiesCents, long otherIncomeCents, long expenseCents, long refundedCents,
                List<SourceTotal> sources, List<Movement> movements) {
        public long resultCents() {
            return familiesCents - refundedCents + otherIncomeCents - expenseCents;
        }
    }

    /** @param sourceId or null */
    record NewMovement(UUID id, String kind, String concept, int amountCents, LocalDate date, UUID sourceId) {
    }

    /** @param roundId null for the open one, or the last one */
    View view(UUID roundId);

    /** Idempotent by its id. */
    Movement record(NewMovement movement);

    /** It stays, with its reason, and no longer counts. Idempotent. */
    Movement voided(UUID id, String reason);
}
