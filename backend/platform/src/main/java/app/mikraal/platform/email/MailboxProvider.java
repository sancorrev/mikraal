package app.mikraal.platform.email;

import java.net.URI;

/**
 * Package 11. Where a group's own mailbox lives (Google, Microsoft): connecting it with the permission to send and
 * nothing else, and sending from it. Who may connect it, where its credential is kept and what happens when it is lost
 * are the activities module's.
 *
 * <p>The code, the credential and the access token are secrets: never in a log, an error nor an answer. No exception
 * from here carries what the provider said, only our own words.
 */
public interface MailboxProvider {

    /** {@code google}, {@code microsoft} or {@code local}. */
    String name();

    /** The page where the group allows it. {@code challenge}: PKCE, S256. */
    URI authorizationUrl(String state, String challenge);

    /** @throws Rejected if the code is no good or the permission is not exactly to send @throws Unavailable */
    Connection connect(String code, String verifier);

    /** @param credential what allows sending from now on (the refresh token). Encrypted wherever it is kept */
    record Connection(String address, String credential) {
        @Override
        public String toString() {
            return "Connection[hidden]";
        }
    }

    /**
     * A permission to send for a while, kept in memory only.
     *
     * @param renewedCredential the one that replaces the credential, or null: it has to be saved before going on
     */
    record Access(String token, String renewedCredential) {
        @Override
        public String toString() {
            return "Access[hidden]";
        }
    }

    /** @throws Disconnected if the provider no longer accepts the credential @throws Unavailable */
    Access access(String credential);

    /** So that the next {@link #access} asks the provider again. */
    void forget(String credential);

    /** @throws AccessRefused if the access is no longer good @throws Disconnected @throws Unavailable */
    void send(String accessToken, String from, String fromName, EmailChannel.Email email);

    /** As far as the provider allows it; it never fails. */
    void revoke(String credential);

    /** The connection cannot be made. {@code reason}: {@code code} or {@code permission}. */
    class Rejected extends RuntimeException {
        private final String reason;

        public Rejected(String reason) {
            super("Mailbox connection rejected: " + reason, null, false, false);
            this.reason = reason;
        }

        public String reason() {
            return reason;
        }
    }

    /** For good: only connecting it again helps. */
    class Disconnected extends RuntimeException {
        public Disconnected() {
            super("The provider no longer accepts the mailbox", null, false, false);
        }
    }

    class AccessRefused extends RuntimeException {
        public AccessRefused() {
            super("The provider refused the access", null, false, false);
        }
    }

    /** For now: a network failure, a quota, an error of the provider or of this installation's configuration. */
    class Unavailable extends RuntimeException {
        public Unavailable(String what) {
            super("Mailbox provider unavailable: " + what, null, false, false);
        }
    }
}
