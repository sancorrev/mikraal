package app.mikraal.access.internal;

import java.net.URI;
import java.time.Duration;

/**
 * mikraal's webs as clients of the identity provider, with standard OpenID Connect only (D4): code with PKCE, renewal and
 * revocation. Nothing here depends on which provider it is.
 */
interface OidcClient {

    /** A web registered at the provider. */
    record Registration(String clientId, String clientSecret, URI redirectUri) {
    }

    /** @param refreshExpiresIn null if the provider does not say */
    record Tokens(String access, String refresh, Duration accessExpiresIn, Duration refreshExpiresIn) {
    }

    /**
     * What is asked of the provider's pages.
     *
     * @param maxAge how long ago the person may have identified themselves there, at most, not to be asked again
     *               ({@code max_age}); zero always asks ({@code prompt=login})
     */
    record Request(boolean signUp, Duration maxAge) {
    }

    /** Who signed in, from the already validated ID token. */
    record Identity(String subject, String sid) {
    }

    /** @param identifiedAgo time since they identified themselves ({@code auth_time}), by the provider's own clock */
    record SignedIn(Identity identity, Duration identifiedAgo, Tokens tokens) {
    }

    /** The provider answered that the code or the refresh token is not valid. */
    final class Rejected extends Exception {
        private static final long serialVersionUID = 1L;

        Rejected() {
            super("rejected by the identity provider", null, false, false);
        }
    }

    /** The provider did not answer, or not as expected. Without its message, which could carry a token. */
    final class Unavailable extends RuntimeException {
        private static final long serialVersionUID = 1L;

        Unavailable(String reason) {
            super(reason, null, false, true);
        }
    }

    URI authorizationUrl(Registration web, Request request, String state, String nonce, String codeChallenge);

    /**
     * Exchanges the code and validates the ID token: signature, issuer, audience, expiry and nonce. One that does not say
     * when the person identified themselves is rejected.
     */
    SignedIn exchange(Registration web, String code, String verifier, String nonce) throws Rejected;

    Tokens renew(Registration web, String refreshToken) throws Rejected;

    /** Ends the provider's session of that refresh token (RFC 7009). One already expired is fine. */
    void revoke(Registration web, String refreshToken);

    /** Whether the {@code iss} of the answer (RFC 9207) is this provider; missing is accepted. */
    boolean isIssuer(String iss);
}
