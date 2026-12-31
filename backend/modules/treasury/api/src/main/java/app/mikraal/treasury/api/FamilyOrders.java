package app.mikraal.treasury.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Package 15. What a family can order for the members it has the right to pay for, and what it ordered. Not ordering owes nothing.
 * The permissions are checked here, not in the BFF.
 */
public interface FamilyOrders {

    /** @param size null if the item has only one */
    record Choice(UUID itemId, String size, int quantity) {
    }

    /**
     * @param canChange     the form is open and nobody sent a proof
     * @param paymentStatus as in {@link Payments}; cancelled if the group decided not to ask for it
     */
    record Order(UUID id, long version, List<OrderForms.Line> lines, int totalCents, UUID paymentId, String paymentStatus, boolean canChange,
                 boolean delivered, Instant placedAt) {
    }

    /** @param order null if nothing was ordered */
    record ForMember(FamilyPayments.Member member, Order order) {
    }

    record Form(UUID id, String title, String description, boolean open, LocalDate orderBy, LocalDate payBy, List<OrderForms.Item> items,
                List<ForMember> members) {
    }

    /** Those that are open and those they ordered from, the first to close before. */
    List<Form> forms();

    Form form(UUID id);

    /**
     * Idempotent by the order's id.
     *
     * @param totalCents what the family saw: if it is no longer that, nothing is ordered
     */
    Form place(UUID form, UUID order, UUID member, List<Choice> choices, int totalCents);

    /** What it already had keeps its price. */
    Form change(UUID order, long version, List<Choice> choices, int totalCents);

    Form cancel(UUID order);
}
