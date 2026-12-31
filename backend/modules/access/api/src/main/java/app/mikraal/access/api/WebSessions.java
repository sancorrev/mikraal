package app.mikraal.access.api;

import java.net.URI;
import java.time.Duration;
import java.util.Optional;

/**
 * Sessions of the browsers (package 02, D8): signing in happens on the identity provider's pages, the tokens stay here,
 * encrypted, and the browser only gets an opaque identifier. Each web ({@code family}, {@code kraal}) has its own
 * sessions: one's identifier is worth nothing in the other.
 *
 * <p>The identifiers these methods return are credentials: they go in a cookie JavaScript cannot read, and never to a log.
 */
public interface WebSessions {

    /** Where the provider returns the person, on each web's own domain. Registered at the provider. */
    String CALLBACK_PATH = "/v1/session/callback";

    /** {@code SIGN_IN_AGAIN}: the provider always asks for the password, before something that cannot be undone. */
    enum Intent { SIGN_IN, SIGN_IN_AGAIN, SIGN_UP }

    /**
     * @param authorizationUrl the provider's address, to take the person there
     * @param attempt          identifies this attempt when coming back, in the same browser
     */
    record Started(URI authorizationUrl, String attempt, Duration validity) {
    }

    /** What the provider sends back in the address. Any of them can be missing or made up. */
    record Answer(String state, String code, String issuer) {
    }

    record Opened(String session, Duration validity) {
    }

    /** Starts signing in or up on a web. The provider's pages use the current request's language if they have it. */
    Started start(String web, Intent intent);

    /**
     * Opens a new session with the provider's answer; the one this browser had, if any, stops existing. Each attempt and
     * each code work once. {@link SignInFailed} if something does not match.
     */
    Opened finish(String web, String attempt, Answer answer, Optional<String> previous);

    /**
     * A valid access token of the session, renewed if needed; empty if the session is over (expired, closed or made up).
     * Several requests at once renew it only once.
     */
    Optional<String> accessToken(String web, String session);

    /**
     * Closes the session here and at the provider. If the provider fails, the session no longer works but is kept to
     * finish closing it by repeating this.
     */
    void close(String web, String session);

    /** Deletes what has expired. Returns how many sessions and attempts. */
    int removeExpired();
}
