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

    @Bean
    @Primary
    JwtDecoder testDecoder() throws Exception {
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
        public volatile boolean fail;

        @Override
        public void closeSessions(String idpSubject) {
            if (fail) {
                throw new IllegalStateException("forced failure");
            }
            closed.add(idpSubject);
        }
    }

    @Bean
    @org.springframework.context.annotation.Primary
    FakeProvider fakeProvider() {
        return new FakeProvider();
    }

    /** Records the emails instead of sending them (package 08 checks the reminders and their generic text). */
    public static final class RecordingEmail implements app.mikraal.platform.email.EmailChannel {
        public final java.util.List<Email> sent = new java.util.concurrent.CopyOnWriteArrayList<>();

        @Override
        public void send(Email email) {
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
