package app.mikraal.access.api;

import java.util.Optional;
import java.util.UUID;

/**
 * Server-side session (S2). The active group comes from here, through the validated token's {@code sid}, and never from a
 * request parameter.
 *
 * <p>The webs of a browser share the {@code sid}, but each has its own active group (S212). {@code web} is the one whose
 * session cookie was validated ({@link WebSessions}); empty for a token in the header, which has a group of its own too.
 */
public interface Sessions {

    /**
     * @param accountId mikraal account; empty if the person has not completed signup yet
     * @param tenantId  active group; empty if none has been chosen
     * @param closed    the session was closed (close all sessions): the request is rejected
     */
    record ResolvedSession(Optional<UUID> accountId, Optional<UUID> tenantId, boolean closed) {

        public ResolvedSession(Optional<UUID> accountId, Optional<UUID> tenantId) {
            this(accountId, tenantId, false);
        }
    }

    /** Resolves the identity provider subject and the token's {@code sid}, with the active group of that web. */
    ResolvedSession resolve(String idpSubject, String sid, Optional<String> web);

    /**
     * Sets the active group of the account's session in that web, and in no other. Only if the account has a current link or position in
     * that group; otherwise {@link NotLinkedToGroup}. Used by {@code PUT /v1/session/context} (package 02).
     */
    void setGroup(UUID accountId, String sid, Optional<String> web, UUID tenantId);

    /** Closes one session: its tokens stop working here at once. Nothing to do if the person has no account yet. */
    void close(String idpSubject, String sid);
}
