package app.mikraal.treasury.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Package 13. Payments set up for many: a title, a total, whom they are for and when each part is due. A fee is of the round
 * that is open. It also applies to whoever comes later, and what is left of it is cancelled for whoever leaves.
 */
public interface Fees {

    String ACTIVE = "active";
    String CLOSED = "closed";

    /** @param dueDates one for each part, in order; the parts always add up to the total */
    record NewFee(UUID id, String title, int amountCents, boolean allSections, List<UUID> sectionIds, List<LocalDate> dueDates,
                  boolean siblingDiscount) {
    }

    record Instalment(int position, LocalDate dueDate, int amountCents) {
    }

    /** @param members how many it was asked of, among those whose payment is not cancelled */
    record Fee(UUID id, String title, int amountCents, boolean allSections, List<PaymentManagement.Section> sections, String roundName,
               List<Instalment> instalments, boolean siblingDiscount, String status, int members, long askedCents, long paidCents,
               Instant createdAt) {
    }

    /** Newest first. */
    List<Fee> list();

    /** Idempotent by its id. */
    Fee create(NewFee fee);

    /**
     * It no longer applies to whoever comes later.
     *
     * @param cancelUnpaid also cancels what nobody has sent a proof of
     */
    Fee close(UUID id, boolean cancelUnpaid);
}
