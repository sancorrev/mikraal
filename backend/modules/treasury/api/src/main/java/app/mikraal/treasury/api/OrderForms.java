package app.mikraal.treasury.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Package 15. What the group lets families order: items with a price and sizes, until a day. Only whoever orders something owes
 * anything. For whoever handles the group's money.
 */
public interface OrderForms {

    String ACTIVE = "active";
    String CLOSED = "closed";

    String PLACED = "placed";
    String DELIVERED = "delivered";
    String CANCELLED = "cancelled";

    /** Which orders are cancelled when a form is closed. */
    enum Cancel { NONE, UNPAID, ALL }

    /** @param sizes in the order they are chosen from; empty if there is only one */
    record Item(UUID id, String name, int priceCents, List<String> sizes) {
    }

    /**
     * @param orderBy the last day to order, by the group's clock
     * @param payBy   the last day to pay
     */
    record Content(String title, String description, boolean allSections, List<UUID> sectionIds, LocalDate orderBy, LocalDate payBy, List<Item> items) {
    }

    /**
     * @param open   it can still be ordered from today
     * @param orders how many, without the cancelled ones; the cents, without what is no longer asked for
     */
    record Form(UUID id, long version, String title, String description, boolean allSections, List<PaymentManagement.Section> sections, String roundName,
                LocalDate orderBy, LocalDate payBy, List<Item> items, String status, boolean open, int orders, int delivered, long askedCents,
                long paidCents, Instant createdAt) {
    }

    /** How many of an item and size were ordered, and how many of those are paid. */
    record Units(UUID itemId, String name, String size, int quantity, int paid) {
    }

    record Detail(Form form, List<Units> units) {
    }

    /** @param size null if the item has only one */
    record Line(UUID itemId, String name, String size, int quantity, int priceCents) {
    }

    /** @param paymentStatus as in {@link Payments}: cancelled in a live order is one the treasury decided not to ask for */
    record MemberOrder(UUID id, PaymentManagement.Member member, List<Line> lines, int totalCents, String status, UUID paymentId, String paymentStatus,
                       boolean overdue, Instant placedAt, Instant deliveredAt) {
    }

    /** Newest first. */
    List<Form> list();

    Detail detail(UUID id);

    /** Idempotent by its id. */
    Detail create(UUID id, Content content);

    /** What was already ordered keeps its price; the day to pay moves for whoever has not sent a proof. */
    Detail change(UUID id, long version, Content content);

    Detail close(UUID id, Cancel cancel);

    /** By surnames, the cancelled ones last. */
    List<MemberOrder> orders(UUID form);

    /** What nobody paid is no longer asked for, and what was paid is left to be refunded. */
    List<MemberOrder> cancel(UUID order);

    /** Handed over, or not in the end. All of them or none. */
    List<MemberOrder> deliver(UUID form, Set<UUID> orders, boolean delivered);
}
