package app.mikraal.treasury.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Package 13. What a family has to pay and has paid. Only of the members the account has the right to pay for: without it
 * neither the amounts nor the proofs are seen. The permissions are checked here, not in the BFF.
 */
public interface FamilyPayments {

    record Member(UUID id, String name, boolean isMe) {
    }

    /**
     * @param instalment null if it is paid at once
     * @param overdue    it is to be paid and its day passed. One whose proof was sent is not, however long the review takes
     */
    record Payment(UUID id, Member member, String kind, String title, Payments.Instalment instalment, int amountCents, LocalDate dueDate,
                   String status, boolean overdue, Instant sentAt, Instant paidAt, UUID activityId) {
    }

    /** What was paid during a round. */
    record Round(UUID id, String name, List<Payment> payments) {
    }

    /**
     * @param toPay soonest first
     * @param history newest round first
     */
    record Overview(int toPayCents, List<Payment> toPay, List<Payment> inReview, List<Round> history) {
    }

    /**
     * Where to transfer.
     *
     * @param changed it is not the one this family knew, and the account has not said yet that it saw it
     */
    record Account(UUID id, String holder, String iban, Instant since, boolean changed) {
    }

    /** @param familyMessage why it was rejected */
    record Proof(UUID id, String status, Instant sentAt, boolean sentByMe, String familyMessage) {
    }

    /**
     * @param reference what to write in the transfer, exactly
     * @param account   only while there is something to pay; null if the group has not said it yet
     * @param proofs    newest first
     * @param receipt   once it is paid
     */
    record Detail(Payment payment, String reference, int baseCents, int siblingDiscountCents, Account account, List<Proof> proofs,
                  Payments.Receipt receipt, boolean canSend) {
    }

    /** Of all the members, or of one of them. */
    Overview overview(UUID memberId);

    Detail detail(UUID id);

    /** Idempotent by the proof's id. */
    Payments.Upload startProof(UUID paymentId, UUID proofId, String mimeType, long size, String name);

    /** What was uploaded is checked and the payment stays in review. Idempotent. */
    Detail sendProof(UUID paymentId, UUID proofId);

    /** Only one's own: a proof can carry the bank details of whoever paid. */
    Payments.Link proofLink(UUID paymentId, UUID proofId);

    Payments.File receipt(UUID paymentId);

    /** The account saw that it changed. Idempotent. */
    void acknowledgeAccount(UUID groupAccountId);
}
