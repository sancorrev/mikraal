package app.mikraal.treasury.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Package 13. What is proposed to whoever comes in: the instalments still to come of the fees that apply to them. The family
 * sees nothing until the treasury confirms it, and only then its payments exist.
 */
public interface PaymentPlans {

    /** @param amountCents what will be asked for; 0 leaves it out */
    record Line(UUID id, String title, Payments.Instalment instalment, LocalDate dueDate, int baseCents, int siblingDiscountCents,
                int amountCents, boolean adjusted) {
    }

    record Plan(UUID id, long version, String status, PaymentManagement.Member member, int siblings, List<Line> lines, int totalCents,
                String adjustmentReason, Instant proposedAt) {
    }

    record LineChange(UUID id, int amountCents, LocalDate dueDate) {
    }

    /** Those to confirm, whoever has waited longest first. */
    List<Plan> toConfirm();

    Plan detail(UUID id);

    /** @param reason only the kraal reads it */
    Plan adjust(UUID id, long version, String reason, List<LineChange> lines);

    /** The family can see its payments from now on. Idempotent. */
    Plan confirm(UUID id, long version);
}
