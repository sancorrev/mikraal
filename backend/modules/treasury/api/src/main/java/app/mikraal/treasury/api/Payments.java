package app.mikraal.treasury.api;

import java.net.URI;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/** Package 13. What a payment is, for the family and for the kraal, and opening what is attached to it. */
public interface Payments {

    String PENDING = "pending";
    /** The family sent a proof, and the treasury has not looked at it yet. */
    String IN_REVIEW = "in-review";
    String PAID = "paid";
    /** The proof was not good: another one is needed. */
    String REJECTED = "rejected";
    String CANCELLED = "cancelled";

    String FEE = "fee";
    String ACTIVITY = "activity";
    String INDIVIDUAL = "individual";
    /** What a family ordered (package 15). */
    String ORDER = "order";

    String TRANSFER = "transfer";

    /** Which one of how many, of a fee that is paid in parts. */
    record Instalment(int position, int of) {
    }

    /**
     * One transfer that pays several parts, the same for all of them.
     *
     * @param paymentId the one with the reference that goes in the transfer, and with the receipt
     */
    record Together(UUID paymentId, String reference, int amountCents, int payments) {
    }

    record Receipt(String number, Instant issuedAt) {
    }

    record Upload(UUID id, URI uploadUrl, Map<String, String> headers, Instant expiresAt) {
    }

    /** @param token goes in the address and is a credential: never logged */
    record Link(String token, Instant expiresAt) {
    }

    record File(byte[] content, String mimeType, String name) {
    }
}
