package app.mikraal.access.internal;

import app.mikraal.access.api.Sessions;
import app.mikraal.access.api.SignInFailed;
import app.mikraal.access.api.WebSessions;
import app.mikraal.platform.encryption.OpaqueSecret;
import app.mikraal.platform.errors.BusinessError;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * {@link WebSessions} with the provider's tokens kept in {@link WebSessionStore}. No database connection is held while
 * the provider answers.
 */
class OidcWebSessions implements WebSessions {

    /**
     * @param attempt     how long the person can take on the provider's pages, email verification included
     * @param maxLife     a session never lasts longer, however much it is used
     * @param defaultIdle how long it can be renewed if the provider does not say
     */
    record Settings(Duration attempt, Duration maxLife, Duration defaultIdle) {
    }

    private static final Logger LOG = LoggerFactory.getLogger(OidcWebSessions.class);
    /** The token is renewed a little before it expires, so that it does not do so on the way. */
    static final Duration MARGIN = Duration.ofSeconds(30);
    static final Duration RESERVATION = HttpOidcClient.TIMEOUT.plusSeconds(7);
    private static final long POLL_MS = 50;

    private final Map<String, OidcClient.Registration> webs;
    private final OidcClient provider;
    private final SignInAttempts attempts;
    private final WebSessionStore store;
    private final Sessions sessions;
    private final Clock clock;
    private final Settings settings;

    OidcWebSessions(Map<String, OidcClient.Registration> webs, OidcClient provider, SignInAttempts attempts,
                    WebSessionStore store, Sessions sessions, Clock clock, Settings settings) {
        this.webs = Map.copyOf(webs);
        this.provider = provider;
        this.attempts = attempts;
        this.store = store;
        this.sessions = sessions;
        this.clock = clock;
        this.settings = settings;
    }

    @Override
    public Started start(String web, Intent intent) {
        OidcClient.Registration registration = registration(web);
        OpaqueSecret id = OpaqueSecret.random();
        OpaqueSecret state = OpaqueSecret.random();
        String nonce = OpaqueSecret.random().value();
        String verifier = OpaqueSecret.random().value();
        attempts.insert(id, web, state, new SignInAttempts.OneTime(nonce, verifier), clock.instant().plus(settings.attempt()));
        return new Started(provider.authorizationUrl(registration, intent == Intent.SIGN_UP, state.value(), nonce, challenge(verifier)),
                id.value(), settings.attempt());
    }

    @Override
    public Opened finish(String web, String attempt, Answer answer, Optional<String> previous) {
        OidcClient.Registration registration = registration(web);
        OpaqueSecret id = OpaqueSecret.of(attempt).orElseThrow(SignInFailed::new);
        OpaqueSecret state = OpaqueSecret.of(answer.state()).orElseThrow(SignInFailed::new);
        SignInAttempts.OneTime values = attempts.take(id, web, state, clock.instant()).orElseThrow(SignInFailed::new);
        if (answer.code() == null || answer.code().isBlank() || !provider.isIssuer(answer.issuer())) {
            throw new SignInFailed();
        }
        OidcClient.SignedIn in;
        try {
            in = provider.exchange(registration, answer.code(), values.verifier(), values.nonce());
        } catch (OidcClient.Rejected e) {
            throw new SignInFailed();
        } catch (OidcClient.Unavailable e) {
            throw unavailable("sign in", e);
        }
        if (sessions.resolve(in.identity().subject(), in.identity().sid()).closed()) {
            // All sessions were closed but the provider kept its own open: it is ended now and the person signs in again.
            revoke(registration, in.tokens().refresh());
            throw new SignInFailed();
        }
        Instant now = clock.instant();
        OpaqueSecret session = OpaqueSecret.random();
        store.insert(session, web, in.identity(), in.tokens(), times(in.tokens(), now, now.plus(settings.maxLife())), now);
        // Only here: at the provider it may be the same session that has just been opened.
        previous.flatMap(OpaqueSecret::of).ifPresent(p -> store.delete(p, web));
        return new Opened(session.value(), settings.maxLife());
    }

    @Override
    public Optional<String> accessToken(String web, String session) {
        OidcClient.Registration registration = registration(web);
        Optional<OpaqueSecret> id = OpaqueSecret.of(session);
        if (id.isEmpty()) {
            return Optional.empty();
        }
        long giveUp = System.nanoTime() + RESERVATION.toNanos();
        while (true) {
            Optional<WebSessionStore.Stored> found = store.find(id.get(), web);
            Instant now = clock.instant();
            if (found.isEmpty() || found.get().closed() || !now.isBefore(found.get().times().expiresAt())) {
                return Optional.empty();
            }
            WebSessionStore.Stored s = found.get();
            if (now.isBefore(s.times().accessExpiresAt().minus(MARGIN))) {
                return Optional.of(s.accessToken());
            }
            boolean stillValid = now.isBefore(s.times().accessExpiresAt());
            if (store.reserveRenewal(s, now, now.plus(RESERVATION))) {
                return renew(web, registration, s, stillValid);
            }
            // Another request is renewing it.
            if (stillValid) {
                return Optional.of(s.accessToken());
            }
            if (System.nanoTime() > giveUp) {
                throw new BusinessError("unavailable", 503);
            }
            pause();
        }
    }

    private Optional<String> renew(String web, OidcClient.Registration registration, WebSessionStore.Stored s, boolean stillValid) {
        OidcClient.Tokens tokens;
        try {
            tokens = provider.renew(registration, s.refreshToken());
        } catch (OidcClient.Rejected e) {
            store.delete(s.id(), web);
            return Optional.empty();
        } catch (OidcClient.Unavailable e) {
            store.releaseRenewal(s);
            if (stillValid) {
                LOG.warn("Could not renew a session yet: {}", e.getMessage());
                return Optional.of(s.accessToken());
            }
            throw unavailable("renew a session", e);
        }
        if (!store.renewed(s, tokens, times(tokens, clock.instant(), s.times().endsAt()))) {
            // Closed meanwhile: these tokens must not outlive it.
            revoke(registration, tokens.refresh());
            return Optional.empty();
        }
        return Optional.of(tokens.access());
    }

    @Override
    public void close(String web, String session) {
        OidcClient.Registration registration = registration(web);
        Optional<WebSessionStore.Stored> found = OpaqueSecret.of(session).flatMap(id -> store.find(id, web));
        if (found.isEmpty()) {
            return;
        }
        WebSessionStore.Stored s = found.get();
        store.markClosed(s.id(), clock.instant());
        try {
            provider.revoke(registration, s.refreshToken());
        } catch (OidcClient.Unavailable e) {
            throw unavailable("close a session", e);
        }
        sessions.close(s.identity().subject(), s.identity().sid());
        store.delete(s.id(), web);
    }

    @Override
    public int removeExpired() {
        Instant now = clock.instant();
        return store.deleteExpired(now) + attempts.deleteExpired(now);
    }

    private void revoke(OidcClient.Registration registration, String refreshToken) {
        try {
            provider.revoke(registration, refreshToken);
        } catch (OidcClient.Unavailable e) {
            LOG.error("ALERT could not end a session at the identity provider: {}", e.getMessage());
        }
    }

    private static BusinessError unavailable(String what, OidcClient.Unavailable e) {
        LOG.error("ALERT the identity provider failed to {}: {}", what, e.getMessage());
        return new BusinessError("unavailable", 503);
    }

    private WebSessionStore.Times times(OidcClient.Tokens t, Instant now, Instant end) {
        Instant idle = now.plus(t.refreshExpiresIn() == null ? settings.defaultIdle() : t.refreshExpiresIn());
        return new WebSessionStore.Times(now.plus(t.accessExpiresIn()), idle.isBefore(end) ? idle : end, end);
    }

    private OidcClient.Registration registration(String web) {
        OidcClient.Registration r = webs.get(web);
        if (r == null) {
            throw new IllegalArgumentException("Unknown web");
        }
        return r;
    }

    private static String challenge(String verifier) {
        try {
            return Base64.getUrlEncoder().withoutPadding().encodeToString(
                    MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static void pause() {
        try {
            Thread.sleep(POLL_MS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new BusinessError("unavailable", 503);
        }
    }
}
