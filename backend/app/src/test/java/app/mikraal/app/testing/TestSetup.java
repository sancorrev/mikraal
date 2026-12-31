package app.mikraal.app.testing;

import app.mikraal.app.security.SecurityConfiguration;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.outbox.EventConsumer;
import app.mikraal.platform.outbox.EventReceived;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Test-only pieces: token decoder, per-module consumers and test controllers. */
@TestConfiguration(proxyBeanMethods = false)
public class TestSetup {

    /**
     * The seed is loaded as of the start of the day: many tests go to that day at noon, and past noon what the seed links would not
     * have started yet.
     */
    @Bean
    @org.springframework.core.annotation.Order(org.springframework.core.Ordered.HIGHEST_PRECEDENCE)
    org.springframework.boot.ApplicationRunner seedAtTheStartOfTheDay(java.time.Clock clock) {
        return args -> {
            if (clock instanceof app.mikraal.platform.clock.AdjustableClock c) {
                c.set(java.time.LocalDate.now(java.time.ZoneOffset.UTC).atStartOfDay(java.time.ZoneOffset.UTC).toInstant());
            }
        };
    }

    @Bean
    org.springframework.context.ApplicationListener<org.springframework.boot.context.event.ApplicationReadyEvent> clockBackInTime(java.time.Clock clock) {
        return ready -> {
            if (clock instanceof app.mikraal.platform.clock.AdjustableClock c) {
                c.reset();
            }
        };
    }

    @Bean
    @Primary
    JwtDecoder testDecoder(@Qualifier("jwtDecoder") JwtDecoder real, org.springframework.core.env.Environment env) throws Exception {
        if (env.getProperty("mikraal.test.keycloak", Boolean.class, false)) {
            // With a real provider (WebSessionTest), the backend's own decoder.
            return real;
        }
        NimbusJwtDecoder d = NimbusJwtDecoder.withPublicKey(Tokens.KEY.toRSAPublicKey()).build();
        d.setJwtValidator(SecurityConfiguration.validator(Tokens.ISSUER, Tokens.AUDIENCE));
        return d;
    }

    static EventConsumer consumer(String module, ModuleDb db) {
        return new EventConsumer() {
            public String name() {
                return module + ".test";
            }

            public Set<String> types() {
                return Set.of("access.test-done.v1", "groups.test-done.v1", "treasury.test-done.v1",
                        "activities.test-done.v1");
            }

            public ModuleDb module() {
                return db;
            }

            public void process(EventReceived event) {
            }
        };
    }

    @Bean
    EventConsumer accessConsumer(@Qualifier("accessDb") ModuleDb db) {
        return consumer("access", db);
    }

    @Bean
    EventConsumer groupsConsumer(@Qualifier("groupsDb") ModuleDb db) {
        return consumer("groups", db);
    }

    @Bean
    EventConsumer treasuryConsumer(@Qualifier("treasuryDb") ModuleDb db) {
        return consumer("treasury", db);
    }

    @Bean
    EventConsumer activitiesConsumer(@Qualifier("activitiesDb") ModuleDb db) {
        return consumer("activities", db);
    }

    /** Fake identity provider: records whose sessions are closed and can fail on purpose. */
    public static final class FakeProvider implements app.mikraal.access.api.IdentityProvider {
        public final java.util.List<String> closed = new java.util.concurrent.CopyOnWriteArrayList<>();
        public final java.util.List<String> deleted = new java.util.concurrent.CopyOnWriteArrayList<>();
        public volatile boolean fail;
        /** With a real provider in the test, it is also told. */
        public volatile app.mikraal.access.api.IdentityProvider real;

        @Override
        public void closeSessions(String idpSubject) {
            if (fail) {
                throw new IllegalStateException("forced failure");
            }
            if (real != null) {
                real.closeSessions(idpSubject);
            }
            closed.add(idpSubject);
        }

        @Override
        public void deleteUser(String idpSubject) {
            if (fail) {
                throw new IllegalStateException("forced failure");
            }
            if (real != null) {
                real.deleteUser(idpSubject);
            }
            deleted.add(idpSubject);
        }

        @Override
        public void closeSession(String sid) {
            if (fail) {
                throw new IllegalStateException("forced failure");
            }
            if (real != null) {
                real.closeSession(sid);
            }
        }
    }

    @Bean
    @org.springframework.context.annotation.Primary
    FakeProvider fakeProvider() {
        return new FakeProvider();
    }

    /**
     * Package 09. A pending provider for tests: by default it has nothing. It can fail on purpose (with personal data
     * in the message, which must never reach the log or the answer) or stand in for a later package's provider
     * (payments, package 13) that, by mistake, does not filter by the {@code pay} right itself.
     */
    public static final class TestPendingProvider implements app.mikraal.platform.pending.PendingProvider {
        public volatile boolean fail;
        /** Members to report a payment for, with no check of the pay right. */
        public final java.util.List<Member> payments = new java.util.concurrent.CopyOnWriteArrayList<>();

        @Override
        public String key() {
            return "test";
        }

        @Override
        public Snapshot snapshot() {
            if (fail) {
                throw new IllegalStateException("forced failure for Lucía Herrero Campos");
            }
            java.util.List<Pending> pending = new java.util.ArrayList<>();
            int n = 0;
            for (Member m : payments) {
                pending.add(new Pending("payment", m, new Reference(new java.util.UUID(9, n++), "Cuota inventada"), null, false,
                        true, null, PAY, new Target("payment", null)));
            }
            return new Snapshot(pending, java.util.List.of());
        }

        public void reset() {
            fail = false;
            payments.clear();
        }
    }

    @Bean
    TestPendingProvider testPendingProvider() {
        return new TestPendingProvider();
    }

    /**
     * Package 09. A review queue for the kraal summary, for tests: by default the account decides nothing here (the
     * area does not appear). It can fail on purpose, with personal data in the message.
     */
    public static final class TestReviewQueue implements app.mikraal.platform.pending.ReviewQueueProvider {
        public volatile boolean fail;

        @Override
        public String key() {
            return "test";
        }

        @Override
        public int order() {
            return 1000;
        }

        @Override
        public java.util.Optional<Queue> queue() {
            if (fail) {
                throw new IllegalStateException("forced failure for Lucía Herrero Campos");
            }
            return java.util.Optional.empty();
        }

        public void reset() {
            fail = false;
        }
    }

    @Bean
    TestReviewQueue testReviewQueue() {
        return new TestReviewQueue();
    }

    /** Package 14. One module more that erases, which can fail on purpose halfway. */
    public static final class TestEraser implements app.mikraal.platform.personaldata.PersonalDataEraser {
        public volatile boolean fail;

        @Override
        public String module() {
            return "test";
        }

        @Override
        public void eraseMember(java.util.UUID memberId, Set<java.util.UUID> others) {
            check();
        }

        @Override
        public void eraseAccountInGroup(java.util.UUID accountId, Set<java.util.UUID> people) {
            check();
        }

        private void check() {
            if (fail) {
                throw new IllegalStateException("forced failure for Lucía Herrero Campos");
            }
        }
    }

    @Bean
    TestEraser testEraser() {
        return new TestEraser();
    }

    /** Records the emails instead of sending them (package 08 checks the reminders and their generic text). */
    public static final class RecordingEmail implements app.mikraal.platform.email.EmailChannel {
        public final java.util.List<Email> sent = new java.util.concurrent.CopyOnWriteArrayList<>();
        /** Addresses whose sending fails, with the address in the message: it must never reach the log. */
        public final java.util.Set<String> failing = java.util.concurrent.ConcurrentHashMap.newKeySet();

        @Override
        public void send(Email email) {
            if (failing.contains(email.forWhom())) {
                throw new IllegalStateException("forced failure for " + email.forWhom());
            }
            sent.add(email);
        }

        public java.util.List<Email> to(String address) {
            return sent.stream().filter(e -> e.forWhom().equals(address)).toList();
        }
    }

    @Bean
    @org.springframework.context.annotation.Primary
    RecordingEmail recordingEmail() {
        return new RecordingEmail();
    }

    /**
     * Package 11. Records the pushes and hands them to the local adapter, if there is one. An endpoint can fail (with it
     * in the message: it must never reach the log) or be one the push service no longer knows.
     */
    public static final class RecordingPush implements app.mikraal.platform.push.PushChannel {
        public final java.util.List<Push> sent = new java.util.concurrent.CopyOnWriteArrayList<>();
        public final java.util.Set<String> failing = java.util.concurrent.ConcurrentHashMap.newKeySet();
        public final java.util.Set<String> gone = java.util.concurrent.ConcurrentHashMap.newKeySet();
        private final java.util.Optional<app.mikraal.platform.push.LocalPushChannel> local;

        RecordingPush(java.util.Optional<app.mikraal.platform.push.LocalPushChannel> local) {
            this.local = local;
        }

        @Override
        public Result send(Push push) {
            if (failing.contains(push.to().endpoint())) {
                throw new IllegalStateException("forced failure for " + push.to().endpoint());
            }
            if (gone.contains(push.to().endpoint())) {
                return Result.UNREGISTERED;
            }
            sent.add(push);
            return local.map(l -> l.send(push)).orElse(Result.SENT);
        }

        public java.util.List<Push> to(String endpoint) {
            return sent.stream().filter(p -> p.to().endpoint().equals(endpoint)).toList();
        }
    }

    @Bean
    @org.springframework.context.annotation.Primary
    RecordingPush recordingPush(java.util.Optional<app.mikraal.platform.push.LocalPushChannel> local) {
        return new RecordingPush(local);
    }

    /** Returns the context the request is served with, and fails on purpose. Tests only. */
    @RestController
    static class TestController {

        @GetMapping("/v1/test/context")
        Map<String, Object> context() {
            Map<String, Object> r = new HashMap<>();
            CurrentContext.get().ifPresent(c -> {
                c.account().ifPresent(v -> r.put("accountId", v));
                c.tenant().ifPresent(v -> r.put("tenantId", v));
            });
            r.put("language", app.mikraal.platform.language.Language.current().label());
            return r;
        }

        @GetMapping("/v1/test/failure")
        List<String> failure() {
            throw new IllegalStateException("Internal message with sensitive data: Lucía Herrero Campos");
        }
    }
}
