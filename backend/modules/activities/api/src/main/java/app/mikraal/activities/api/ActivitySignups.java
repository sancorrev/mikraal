package app.mikraal.activities.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Package 12. Who goes to each activity. The family signs up by signing the authorization, waits for a place, accepts the one
 * it is offered, and cancels; the kraal sees who is signed up, offers places and signs up on the spot. The permissions are
 * checked here, not in the BFF.
 */
public interface ActivitySignups {

    String ACCEPTED = "accepted";
    String WAITING = "waiting";
    String PLACE_OFFERED = "place-offered";
    /** The kraal signed them up on the spot: they do not count until the family signs. */
    String AUTHORIZATION_PENDING = "authorization-pending";
    String CANCELLED = "cancelled";
    /** Nobody accepted the offered place in time. */
    String EXPIRED = "expired";
    /** The family refused to authorize what the kraal signed up. */
    String DECLINED = "declined";

    String SIGNED = "signed";
    String TO_SIGN = "to-sign";
    /** What was authorized changed after it was signed. */
    String TO_SIGN_AGAIN = "to-sign-again";

    String FAMILY = "family";
    String KRAAL = "kraal";

    /** One member to sign up. The id is the signup's and, if it is signed now, also its signature's. */
    record Item(UUID id, UUID memberId) {
    }

    /** The text that was shown, as it was read. {@code appVersion} comes from the client. */
    record Shown(UUID versionId, String language, String wording, String sha256, String appVersion) {
    }

    // --- Family ---

    /**
     * @param authorization whether it is signed, or null if there is nothing to sign
     * @param offeredUntil  until when the offered place can be accepted, or null
     * @param complete      nothing is missing: accepted, signed and, if it has a price, paid
     */
    record Signup(UUID id, UUID activityId, UUID memberId, String status, String authorization, Instant offeredUntil,
                  boolean complete, boolean canCancel) {
    }

    /** All or nothing; each one is idempotent by its id. */
    List<Signup> signUp(UUID activityId, Shown shown, List<Item> items);

    Signup joinWaitlist(UUID activityId, Item item);

    /** Accepts an offered place, authorizes what the kraal signed up, or signs again. Idempotent by the signature's id. */
    Signup authorize(UUID signupId, UUID signatureId, Shown shown);

    Signup cancel(UUID signupId);

    // --- Kraal ---

    /**
     * Of the whole activity.
     *
     * @param toSign     with a place and without their family's signature, for the first time or again
     * @param freePlaces null if there is no limit
     */
    record Summary(int accepted, int incomplete, int authorizationPending, int toSign, int offered, int waiting, Integer freePlaces) {
    }

    /**
     * @param section      where they are today, or null
     * @param healthRecord whether they have one; null for whoever cannot open it
     */
    record Entry(UUID id, UUID memberId, String name, String surnames, Notices.Section section, String status, String authorization,
                 boolean complete, String origin, Instant requestedAt, Instant offeredUntil, Boolean healthRecord) {
    }

    record Listed(Summary summary, List<Entry> signups) {
    }

    /** The members the account sees in the kraal, first those who lack something. */
    Listed list(UUID activityId);

    record Candidate(UUID memberId, String name, String surnames, Notices.Section section) {
    }

    /** Whom the account can sign up on the spot, whether or not there is a place left. */
    List<Candidate> candidates(UUID activityId);

    /** Idempotent by its id. */
    Entry signUpOnTheSpot(UUID activityId, Item item);

    /** Offering it again changes nothing. */
    Entry offer(UUID activityId, UUID signupId);
}
