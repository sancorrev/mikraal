package app.mikraal.platform.config;

import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.files.S3Store;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.db.ModuleDbFactory;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.db.DbProperties;
import app.mikraal.platform.encryption.KeyStore;
import app.mikraal.platform.encryption.LocalKeyStore;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.email.SmtpEmailChannel;
import app.mikraal.platform.outbox.EventConsumer;
import app.mikraal.platform.outbox.EventErrors;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.platform.outbox.SchemaRegistry;
import app.mikraal.platform.outbox.Dispatcher;
import java.time.Clock;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import tools.jackson.databind.json.JsonMapper;

/**
 * Platform pieces. Third-party adapters are chosen by configuration; development ones are only
 * enabled by their property, which only exists in the local profile.
 */
@Configuration(proxyBeanMethods = false)
public class PlatformConfiguration {

    static final String[] MODULES = {"platform", "access", "groups", "treasury", "activities"};

    @Bean
    ModuleDbFactory moduleDbFactory(Environment env) {
        String url = env.getRequiredProperty("mikraal.db.url");
        int pool = env.getProperty("mikraal.db.pool", Integer.class, 5);
        Map<String, DbProperties.Credentials> cred = new HashMap<>();
        for (String m : MODULES) {
            String p = "mikraal.db." + m + ".";
            cred.put(m, new DbProperties.Credentials(
                    env.getRequiredProperty(p + "user"), env.getRequiredProperty(p + "password"),
                    env.getRequiredProperty(p + "owner-user"), env.getRequiredProperty(p + "owner-password")));
        }
        return new ModuleDbFactory(new DbProperties(url, pool, cred));
    }

    @Bean(destroyMethod = "close")
    ModuleDb platformDb(ModuleDbFactory factory) {
        return factory.create("platform", false);
    }

    @Bean
    KeyStore keyStore(Environment env) {
        String local = env.getProperty("mikraal.encryption.local-master-key");
        boolean development = env.acceptsProfiles(org.springframework.core.env.Profiles.of("local | test"));
        if (local == null || local.isBlank() || !development) {
            throw new IllegalStateException(
                    "No KeyStore: the KMS adapter is pending and the local key only exists in the local profile");
        }
        return new LocalKeyStore(local);
    }

    /** Key of the file links (package 05): base64, at least 32 bytes. In each environment, from its secrets. */
    @Bean
    app.mikraal.platform.files.FileLinks fileLinks(Environment env, Clock clock) {
        byte[] key = java.util.Base64.getDecoder().decode(env.getRequiredProperty("mikraal.files.link-key"));
        return new app.mikraal.platform.files.FileLinks(key, clock);
    }

    @Bean
    FieldEncryption fieldEncryption(@Qualifier("platformDb") ModuleDb db, KeyStore store, Clock clock) {
        return new FieldEncryption(db, store, clock);
    }

    @Bean
    Audit audit(@Qualifier("platformDb") ModuleDb db, Clock clock) {
        return new Audit(db, clock);
    }

    @Bean
    EventErrors eventErrors(@Qualifier("platformDb") ModuleDb db, Clock clock) {
        return new EventErrors(db, clock);
    }

    /** Package 14. The terms are assumptions until a professional validates them (D6): only locally and in tests as they are. */
    @Bean
    app.mikraal.platform.personaldata.Retention retention(Environment env) {
        String p = "mikraal.privacy.";
        if (env.getProperty(p + "draft", Boolean.class, true) && !env.getProperty(p + "allow-draft", Boolean.class, false)) {
            throw new IllegalStateException("The retention of personal data is a DRAFT (D6): cannot start in this environment");
        }
        return app.mikraal.platform.personaldata.Retention.read(k -> env.getProperty(p + "retention." + k));
    }

    @Bean
    SchemaRegistry schemaRegistry() {
        return new SchemaRegistry();
    }

    @Bean(destroyMethod = "close")
    Dispatcher dispatcher(List<Outbox> outboxes, List<EventConsumer> consumers,
                          List<app.mikraal.platform.outbox.AccountEventConsumer> accountConsumers,
                          GroupSource groups, EventErrors errors, JsonMapper json, Clock clock, Environment env) {
        Dispatcher r = new Dispatcher(outboxes, consumers, accountConsumers, groups, errors, json, clock,
                env.getProperty("mikraal.events.max-attempts", Integer.class, 10));
        if (env.getProperty("mikraal.events.dispatcher-enabled", Boolean.class, true)) {
            r.start(Duration.ofMillis(env.getProperty("mikraal.events.interval-ms", Long.class, 500L)));
        }
        return r;
    }

    @Bean(destroyMethod = "close")
    FileStore fileStore(Environment env) {
        String p = "mikraal.files.";
        return new S3Store(new S3Store.Config(
                env.getRequiredProperty(p + "endpoint"),
                env.getProperty(p + "public-endpoint", env.getRequiredProperty(p + "endpoint")),
                env.getProperty(p + "region", "eu-south-2"),
                env.getRequiredProperty(p + "bucket"),
                env.getRequiredProperty(p + "access-key"),
                env.getRequiredProperty(p + "secret-key"),
                env.getProperty(p + "create-bucket", Boolean.class, false)));
    }

    @Bean
    EmailChannel emailChannel(Environment env) {
        return smtp(env);
    }

    private static SmtpEmailChannel smtp(Environment env) {
        return new SmtpEmailChannel(env.getRequiredProperty("mikraal.email.smtp.host"),
                env.getProperty("mikraal.email.smtp.port", Integer.class, 25),
                env.getRequiredProperty("mikraal.email.sender"));
    }

    /**
     * Where a group can connect its own mailbox (package 11): each provider only if this installation has its client id
     * and secret, which are never in the repository. The local one, only in the local profile.
     */
    @Bean
    app.mikraal.platform.email.MailboxProviders mailboxProviders(Environment env, JsonMapper json, Clock clock) {
        String p = "mikraal.email.mailbox.";
        List<app.mikraal.platform.email.MailboxProvider> all = new java.util.ArrayList<>();
        if (!env.getProperty(p + "google.client-id", "").isBlank()) {
            all.add(new app.mikraal.platform.email.GoogleMailbox(env.getRequiredProperty(p + "google.client-id"),
                    env.getRequiredProperty(p + "google.client-secret"), uri(env, "redirect-uri"), uri(env, "google.authorization-url"),
                    uri(env, "google.token-url"), uri(env, "google.revocation-url"), uri(env, "google.api-url"), json, clock));
        }
        if (!env.getProperty(p + "microsoft.client-id", "").isBlank()) {
            all.add(new app.mikraal.platform.email.MicrosoftMailbox(env.getRequiredProperty(p + "microsoft.client-id"),
                    env.getRequiredProperty(p + "microsoft.client-secret"), uri(env, "redirect-uri"),
                    uri(env, "microsoft.authorization-url"), uri(env, "microsoft.token-url"), uri(env, "microsoft.api-url"), json, clock));
        }
        if (env.acceptsProfiles(org.springframework.core.env.Profiles.of("local"))) {
            all.add(new app.mikraal.platform.email.LocalMailbox(smtp(env), uri(env, "redirect-uri")));
        }
        return new app.mikraal.platform.email.MailboxProviders(all);
    }

    private static java.net.URI uri(Environment env, String key) {
        return java.net.URI.create(env.getRequiredProperty("mikraal.email.mailbox." + key));
    }

    /** The phone of the local environment (package 11). */
    @Bean
    @org.springframework.context.annotation.Profile("local")
    app.mikraal.platform.push.LocalPushChannel localPushChannel() {
        return new app.mikraal.platform.push.LocalPushChannel();
    }

    /** The push services a browser may be registered with (package 11). In every profile, the local one included. */
    @Bean
    app.mikraal.platform.push.PushEndpoints pushEndpoints(Environment env) {
        return new app.mikraal.platform.push.PushEndpoints(
                List.of(env.getRequiredProperty("mikraal.push.allowed-hosts").strip().split("\\s*,\\s*")));
    }

    /**
     * Elsewhere, Web Push with this installation's VAPID keys. Without them every push fails, with its retries and its
     * alert, and email goes on.
     */
    @Bean
    @org.springframework.context.annotation.Profile("!local")
    app.mikraal.platform.push.PushChannel webPushChannel(Environment env, app.mikraal.platform.push.PushEndpoints endpoints,
                                                         JsonMapper json, Clock clock) {
        String p = "mikraal.push.vapid.";
        if (env.getProperty(p + "private-key", "").isBlank()) {
            return push -> {
                throw new IllegalStateException("No push service configured");
            };
        }
        return new app.mikraal.platform.push.WebPushChannel(endpoints, new app.mikraal.platform.push.Vapid(
                env.getRequiredProperty(p + "public-key"), env.getRequiredProperty(p + "private-key"),
                env.getRequiredProperty(p + "subject"), json), json, clock);
    }

    /** Helper so each module builds its outbox with the same pieces. */
    public static Outbox outbox(ModuleDb db, SchemaRegistry schemas, EventErrors errors, JsonMapper json,
                                Clock clock) {
        return new Outbox(db, schemas, errors, json, clock);
    }

    @Bean
    app.mikraal.platform.language.TextCatalog textCatalog() {
        return new app.mikraal.platform.language.TextCatalog();
    }
}
