package app.mikraal.treasury.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Package 13. The payments of the active group for whoever handles its money: looking at the proofs, asking one family for a
 * payment and writing down the refunds. The permissions are checked here, not in the BFF.
 */
public interface PaymentManagement {

    String REFUNDED = "refunded";
    String NOT_REFUNDED = "not-refunded";

    /** What is due before today and what has its refund to settle: not states of a payment, but ways of looking for them. */
    String OVERDUE = "overdue";
    String REFUND_DUE = "refund-due";

    record Section(UUID id, String name, String type) {
    }

    /** @param section where they are today, or null */
    record Member(UUID id, String name, String surnames, Section section) {
    }

    /** @param outcome null until the treasury says what it did */
    record Refund(String reason, Instant since, String outcome, Instant settledAt) {
    }

    /** Marked as paid without a proof (package 17). */
    record ByHand(String method, LocalDate receivedOn) {
    }

    /**
     * Each time it was marked, undone or not.
     *
     * @param note         only for the treasury, or null
     * @param name         of whoever marked it, or null if they are no longer in the group's records
     * @param undoneAt     null while it stands, like its reason
     */
    record HandRecord(String method, LocalDate receivedOn, String note, String name, String surnames, Instant recordedAt, String receiptNumber,
                      Instant undoneAt, String undoneReason) {
    }

    /** @param byHand or null */
    record Payment(UUID id, Member member, String kind, String title, Payments.Instalment instalment, int amountCents, LocalDate dueDate,
                   String status, boolean overdue, String reference, Instant sentAt, Instant paidAt, Refund refund, Payments.Together together, ByHand byHand) {
    }

    record Page(List<Payment> payments, boolean hasMore) {
    }

    /** Of the whole group, for the open round and whatever is left of the others. */
    record Summary(int toPay, long toPayCents, int overdue, long overdueCents, int inReview, int refundsDue, int plansToConfirm) {
    }

    /** @param name of whoever sent it, or null if they are no longer in the group's records */
    record Proof(UUID id, String status, String mimeType, Instant sentAt, String name, String surnames, Instant reviewedAt, String familyMessage) {
    }

    record Step(String from, String to, String actor, String reason, Instant at) {
    }

    record Detail(Payment payment, int baseCents, int siblingDiscountCents, String adjustmentReason, UUID activityId, UUID orderFormId, Integer verifiedCents,
                  List<Proof> proofs, List<Step> steps, List<HandRecord> handRecords, Payments.Receipt receipt) {
    }

    /** @param before the last one of the previous page */
    record Search(String status, UUID memberId, String text, UUID before) {
    }

    Summary summary();

    /** In review, whoever has waited longest first; paid, the latest first; the rest, by their day. */
    Page list(Search search);

    Detail detail(UUID id);

    /** Whom a payment can be asked of. */
    List<Member> members();

    /** Idempotent by its id. */
    Detail create(UUID id, UUID memberId, String title, int amountCents, LocalDate dueDate);

    /** The money is in the group's account: the payment is paid and its receipt is issued. Idempotent by the proof. */
    Detail verify(UUID id, UUID proofId);

    /** Another proof is needed. */
    Detail reject(UUID id, UUID proofId, String familyMessage);

    /** Only while the family has sent nothing: a proof always gets its answer first. Idempotent. */
    Detail cancel(UUID id);

    Detail settleRefund(UUID id, String outcome);

    Payments.Link proofLink(UUID id, UUID proofId);

    Payments.File receipt(UUID id);
}
