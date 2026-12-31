package app.mikraal.treasury.api;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Package 17. Who has paid, for whoever handles the group's money, and marking payments as paid without a proof: in cash, or
 * because it was seen in the bank. The permissions are checked here, not in the BFF.
 */
public interface PaymentControl {

    String CASH = "cash";
    String OTHER = "other";

    /** Ways of narrowing the board: who is late with something, who has something left and who has nothing left. */
    String OVERDUE = "overdue";
    String LEFT = "left";
    String SETTLED = "paid";

    /** A fee, an activity or an order form: something many are asked to pay for. */
    record Source(UUID id, String kind, String title) {
    }

    /** @param dueDate that of most people */
    record Part(int position, LocalDate dueDate) {
    }

    /** @param byHand how it was paid, if it was marked by hand, or null */
    record BoardPayment(UUID id, String title, int position, int amountCents, String status, boolean overdue, String byHand) {
    }

    /** @param leftCents also what waits with a proof */
    record Row(PaymentManagement.Member member, boolean inGroup, long askedCents, long paidCents, long leftCents, List<BoardPayment> payments) {
    }

    /**
     * @param source what it is of, or null if it is of everything
     * @param parts  empty if it is of everything
     * @param people like the cents, whatever the filters
     */
    record Board(List<Source> sources, Source source, List<Part> parts, int people, long askedCents, long paidCents, List<Row> rows) {
    }

    /** @param sourceId null for what is asked for in the open round and what is left of the others */
    record Filter(UUID sourceId, UUID sectionId, String state, String text) {
    }

    /** @param note only for the treasury, or null */
    record Received(String method, LocalDate receivedOn, String note) {
    }

    Board board(Filter filter);

    /** What the board shows, for a spreadsheet. Audited. */
    Payments.File file(Filter filter);

    /** All or none, with one receipt for each member and source. Idempotent by its id. */
    List<PaymentManagement.Payment> record(UUID id, Collection<UUID> paymentIds, Received received);

    /** With the others that share its receipt, which is void. Idempotent. */
    PaymentManagement.Detail undo(UUID paymentId, String reason);
}
