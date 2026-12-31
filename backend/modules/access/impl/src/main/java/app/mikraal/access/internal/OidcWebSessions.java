package app.mikraal.access.internal;

import app.mikraal.access.api.IdentityProvider;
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
import java.util.Comparator;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * {@link WebSessions} with the provider's tokens kept in {@link WebSessionStore}. No database connection is held while
 * the provider answers.
 */
class OidcWebSessions implements WebSessions {

    /**
     * How long the sessions of a web last. The provider can only make them shorter.
     *
     * @param idle    without using it
     * @param maxLife a session never lasts longer, however much it is used
     * @param signIn  how long before setting off to sign in the person may have identified themselves at the provider, for
     *                example in the other web; zero: they always do it again
     */
    record Limits(Duration idle, Duration maxLife, Duration signIn) {
        Limits {
            if (!idle.isPositive() || !maxLife.isPositive() || signIn.isNegative()) {
                throw new IllegalArgumentException("Limits of a web session out of range");
            }
        }

        /** Whether it is recent enough. The provider's times come in whole seconds, so one may seem to be missing. */
        boolean allows(Duration identifiedAgo, Duration sinceSettingOff) {
            return identifiedAgo.compareTo(sinceSettingOff.plus(signIn).plusSeconds(1)) <= 0;
        }
    }

    record Web(OidcClient.Registration registration, Limits limits) {
    }

    private static final Logger LOG = LoggerFactory.getLogger(OidcWebSessions.class);
    /** The token is renewed a little before it expires, so that it does not do so on the way. */
    static final Duration MARGIN = Duration.ofSeconds(30);
    static final Duration RESERVATION = HttpOidcClient.TIMEOUT.plusSeconds(7);
    private static final long POLL_MS = 50;
    /** The use of a session is noted down at most this often: it can end this much early, never late. */
    static final Duration USE_PRECISION = Duration.ofMinutes(1);

    private final Map<String, Web> webs;
    private final OidcClient provider;
    private final IdentityProvider identities;
    private final SignInAttempts attempts;
    private final WebSessionStore store;
    private final Sessions sessions;
    private final Clock clock;
    private final Duration attemptValidity;

    /** @param attemptValidity how long the person can take on the provider's pages, email verification included */
    OidcWebSessions(Map<String, Web> webs, OidcClient provider, IdentityProvider identities, SignInAttempts attempts,
                    WebSessionStore store, Sessions sessions, Clock clock, Duration attemptValidity) {
        this.webs = Map.copyOf(webs);
        this.provider = provider;
        this.identities = identities;
        this.attempts = attempts;
        this.store = store;
        this.sessions = sessions;
        this.clock = clock;
        this.attemptValidity = attemptValidity;
    }

    @Override
    public Started start(String web, Intent intent) {
        Web to = web(web);
        OpaqueSecret id = OpaqueSecret.random();
        OpaqueSecret state = OpaqueSecret.random();
        String nonce = OpaqueSecret.random().value();
        String verifier = OpaqueSecret.random().value();
        Instant now = clock.instant();
        attempts.insert(id, web, state, new SignInAttempts.OneTime(nonce, verifier), now, now.plus(attemptValidity));
        OidcClient.Request request = new OidcClient.Request(intent == Intent.SIGN_UP,
                intent == Intent.SIGN_IN_AGAIN ? Duration.ZERO : to.limits().signIn());
        return new Started(provider.authorizationUrl(to.registration(), request, state.value(), nonce, challenge(verifier)),
                id.value(), attemptValidity);
    }

    @Override
    public Opened finish(String web, String attempt, Answer answer, Optional<String> previous) {
        Web to = web(web);
        OpaqueSecret id = OpaqueSecret.of(attempt).orElseThrow(SignInFailed::new);
        OpaqueSecret state = OpaqueSecret.of(answer.state()).orElseThrow(SignInFailed::new);
        SignInAttempts.Taken taken = attempts.take(id, web, state, clock.instant()).orElseThrow(SignInFailed::new);
        if (answer.code() == null || answer.code().isBlank() || !provider.isIssuer(answer.issuer())) {
            throw new SignInFailed();
        }
        OidcClient.SignedIn in;
        try {
            in = provider.exchange(to.registration(), answer.code(), taken.values().verifier(), taken.values().nonce());
        } catch (OidcClient.Rejected e) {
            throw new SignInFailed();
        } catch (OidcClient.Unavailable e) {
            throw unavailable("sign in", e);
        }
        Instant now = clock.instant();
        if (!to.limits().allows(in.identifiedAgo(), Duration.between(taken.startedAt(), now))) {
            // The provider was asked for it in the address, which goes through the browser: here is where it counts.
            revoke(to.registration(), in.tokens().refresh());
            throw new SignInFailed();
        }
        if (sessions.resolve(in.identity().subject(), in.identity().sid(), Optional.of(web)).closed()) {
            // It was closed but the provider kept its own open: it is ended now and the person signs in again.
            endAtProvider(in.identity().sid());
            throw new SignInFailed();
        }
        OpaqueSecret session = OpaqueSecret.random();
        store.insert(session, web, in.identity(), in.tokens(), times(to.limits(), in.tokens(), now, now.plus(to.limits().maxLife())), now);
        // Only here: at the provider it may be the same session that has just been opened.
        previous.flatMap(OpaqueSecret::of).ifPresent(p -> store.delete(p, web));
        return new Opened(session.value(), to.limits().maxLife());
    }

    @Override
    public Optional<String> accessToken(String web, String session) {
        Web of = web(web);
        Optional<OpaqueSecret> id = OpaqueSecret.of(session);
        if (id.isEmpty()) {
            return Optional.empty();
        }
        long giveUp = System.nanoTime() + RESERVATION.toNanos();
        boolean noted = false;
        while (true) {
            Optional<WebSessionStore.Stored> found = store.find(id.get(), web);
            Instant now = clock.instant();
            if (found.isEmpty() || found.get().closed() || !now.isBefore(found.get().times().expiresAt())) {
                return Optional.empty();
            }
            WebSessionStore.Stored s = found.get();
            if (!noted) {
                noteUse(of.limits(), s, now);
                noted = true;
            }
            if (now.isBefore(s.times().accessExpiresAt().minus(MARGIN))) {
                return Optional.of(s.accessToken());
            }
            boolean stillValid = now.isBefore(s.times().accessExpiresAt());
            if (store.reserveRenewal(s, now, now.plus(RESERVATION))) {
                return renew(web, of, s, stillValid);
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

    private void noteUse(Limits limits, WebSessionStore.Stored s, Instant now) {
        Instant expiresAt = expiry(limits, now, s.times().renewableUntil(), s.times().endsAt());
        if (!expiresAt.isBefore(s.times().expiresAt().plus(USE_PRECISION))) {
            store.used(s, expiresAt, now);
        }
    }

    private Optional<String> renew(String web, Web of, WebSessionStore.Stored s, boolean stillValid) {
        OidcClient.Tokens tokens;
        try {
            tokens = provider.renew(of.registration(), s.refreshToken());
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
        if (!store.renewed(s, tokens, times(of.limits(), tokens, clock.instant(), s.times().endsAt()))) {
            // Closed meanwhile: these tokens must not outlive it.
            revoke(of.registration(), tokens.refresh());
            return Optional.empty();
        }
        return Optional.of(tokens.access());
    }

    @Override
    public void close(String web, String session) {
        OidcClient.Registration registration = web(web).registration();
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
        // Revoking only ends this web's part of the provider's session. The other web of this browser ends with it (S191).
        if (!endAtProvider(s.identity().sid())) {
            throw new BusinessError("unavailable", 503);
        }
        sessions.close(s.identity().subject(), s.identity().sid());
        store.deleteAllWith(s.identity().sid());
    }

    @Override
    public int removeExpired() {
        Instant now = clock.instant();
        int n = attempts.deleteExpired(now);
        for (WebSessionStore.Expired e : store.expired(now)) {
            // The provider remembers the person for longer than the kraal web does: on a shared computer, nobody else could
            // sign in. If it fails, this one and the rest are kept, already useless, for the next time.
            if (!store.inUse(e.sid(), now) && !endAtProvider(e.sid())) {
                break;
            }
            n += store.delete(e);
        }
        return n;
    }

    private boolean endAtProvider(String sid) {
        try {
            identities.closeSession(sid);
            return true;
        } catch (RuntimeException e) {
            LOG.error("ALERT could not end a session at the identity provider: {}", e.getClass().getSimpleName());
            return false;
        }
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

    private static WebSessionStore.Times times(Limits limits, OidcClient.Tokens t, Instant now, Instant end) {
        // Without a time from the provider, ours are the only ones.
        Instant renewable = t.refreshExpiresIn() == null ? end : now.plus(t.refreshExpiresIn());
        return new WebSessionStore.Times(now.plus(t.accessExpiresIn()), renewable, expiry(limits, now, renewable, end), end);
    }

    /** The first of the three: too long without use, the provider would no longer renew it, or its end. */
    private static Instant expiry(Limits limits, Instant now, Instant renewableUntil, Instant end) {
        return Stream.of(now.plus(limits.idle()), renewableUntil, end).min(Comparator.naturalOrder()).orElseThrow();
    }

    private Web web(String web) {
        Web r = webs.get(web);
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
