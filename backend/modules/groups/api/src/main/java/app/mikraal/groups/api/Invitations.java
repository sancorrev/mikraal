package app.mikraal.groups.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Package 03. Single-use, 14-day invitations to guardians and adult members. Only the account whose
 * verified email is the invitation's can accept: the email comes from the validated token, never from the request.
 */
public interface Invitations {

    record NamedPerson(UUID personId, String name, String surnames) {
    }

    record Pending(UUID id, UUID groupId, String groupName, String type, List<NamedPerson> people, Instant expiresIn) {
    }

    record Accepted(UUID groupId, String type) {
    }

    record Request(UUID id, UUID personId, String email) {
    }

    record View(UUID id, UUID personId, String email, String status, Instant createdAt, Instant expiresIn) {
    }

    /** Pending ones for the account's verified email, in any group. */
    List<Pending> mine(String emailVerified);

    Accepted accept(UUID invitationId, String emailVerified);

    /** "They are not my children": it does not link and the secretary sees it. */
    void reject(UUID invitationId, String emailVerified);

    /** Kraal: invite or resend in the active group (secretary or group coordinator). */
    List<View> invite(List<Request> newOnes);

    /** Kraal: cancel a pending invitation of the active group. */
    void cancel(UUID invitationId);
}
