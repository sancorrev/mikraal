package app.mikraal.access.internal;

import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Terms;
import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.IdentityProvider;
import app.mikraal.access.api.Sessions;
import app.mikraal.access.api.WebSessions;
import app.mikraal.platform.db.ModuleDbFactory;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.EventErrors;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.platform.outbox.SchemaRegistry;
import app.mikraal.access.api.LegalTexts;
import app.mikraal.platform.personaldata.PersonalDataEraser;
import app.mikraal.platform.tasks.PeriodicTask;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.io.ResourceLoader;
import tools.jackson.databind.json.JsonMapper;

@Configuration(proxyBeanMethods = false)
class AccessConfiguration {

    @Bean(destroyMethod = "close")
    ModuleDb accessDb(ModuleDbFactory factory) {
        return factory.createModule("access");
    }

    @Bean
    Outbox accessOutbox(@Qualifier("accessDb") ModuleDb db, SchemaRegistry schemas, EventErrors errors,
                        JsonMapper json, Clock clock) {
        return new Outbox(db, schemas, errors, json, clock);
    }

    @Bean
    OpenFgaClient openFgaClient(Environment env, JsonMapper json) {
        OpenFgaClient c = new OpenFgaClient(env.getRequiredProperty("mikraal.permissions.openfga.url"),
                env.getProperty("mikraal.permissions.openfga.store", "mikraal"), json);
        c.prepare();
        return c;
    }

    @Bean
    Permissions permissions(OpenFgaClient fga) {
        return new OpenFgaPermissions(fga);
    }

    @Bean
    Terms terms(Environment env) {
        return ConfiguredTerms.of(env.getRequiredProperty("mikraal.terms.version"),
                env.getRequiredProperty("mikraal.terms.terms-url"),
                env.getRequiredProperty("mikraal.terms.privacy-url"),
                env.getProperty("mikraal.terms.allow-draft", Boolean.class, false));
    }

    /** Keycloak if configured (local); otherwise a provider that cannot close sessions and says so. */
    @Bean
    IdentityProvider identityProvider(Environment env, JsonMapper json) {
        String url = env.getProperty("mikraal.idp.keycloak.url");
        if (url == null || url.isBlank()) {
            return new NoIdentityProvider();
        }
        return new KeycloakProvider(url, env.getRequiredProperty("mikraal.idp.keycloak.realm"),
                env.getRequiredProperty("mikraal.idp.keycloak.client"), env.getRequiredProperty("mikraal.idp.keycloak.secret"), json);
    }

    @Bean
    Accounts accounts(@Qualifier("accessDb") ModuleDb db, @Qualifier("accessOutbox") Outbox outbox, Terms terms,
                    IdentityProvider provider, WebSessionStore webSessions, Clock clock) {
        return new AccountsJdbc(db, outbox, terms, provider, webSessions, clock);
    }

    // --- Package 14: deleting the account, and the legal texts ---

    @Bean
    AccessExporter accessExporter(@Qualifier("accessDb") ModuleDb db, Accounts accounts) {
        return new AccessExporter(db, accounts);
    }

    @Bean
    AccessEraser accessEraser(@Qualifier("accessDb") ModuleDb db, Permissions permissions) {
        return new AccessEraser(db, permissions);
    }

    @Bean
    AccountDeletionJdbc accountDeletion(@Qualifier("accessDb") ModuleDb db, @Qualifier("accessOutbox") Outbox outbox, IdentityProvider provider,
                                        WebSessionStore webSessions, Permissions permissions, ObjectProvider<PersonalDataEraser> erasers, Clock clock) {
        return new AccountDeletionJdbc(db, outbox, provider, webSessions, permissions, erasers, clock);
    }

    @Bean(destroyMethod = "close")
    PeriodicTask accountDeletionTask(AccountDeletionJdbc deletion, Environment env) {
        boolean seeding = env.getProperty("mikraal.seed.exit", Boolean.class, false);
        return new PeriodicTask("account-deletion", Duration.ofMillis(seeding ? 0
                : env.getProperty("mikraal.privacy.account-deletion.interval-ms", Long.class, 60_000L)), deletion::resume);
    }

    @Bean
    LegalTexts legalTexts(Environment env, ResourceLoader resources) throws IOException {
        try (InputStream in = resources.getResource(env.getProperty("mikraal.terms.legal-texts", "classpath:legal/texts/samples.yaml")).getInputStream()) {
            return ConfiguredLegalTexts.load(in, env.getProperty("mikraal.terms.allow-draft", Boolean.class, false));
        }
    }

    @Bean
    WebSessionStore webSessionStore(@Qualifier("accessDb") ModuleDb db) {
        return new WebSessionStore(db);
    }

    /** Without {@code mikraal.web-session.webs} nobody signs in with a browser; the API with a token works the same. */
    @Bean
    WebSessions webSessions(@Qualifier("accessDb") ModuleDb db, WebSessionStore store, Sessions sessions,
                            IdentityProvider identities, JsonMapper json, Clock clock, Environment env) {
        String p = "mikraal.web-session.";
        Map<String, OidcWebSessions.Web> webs = new HashMap<>();
        for (String web : env.getProperty(p + "webs", String[].class, new String[0])) {
            webs.put(web, new OidcWebSessions.Web(
                    new OidcClient.Registration(env.getRequiredProperty(p + web + ".client-id"),
                            env.getRequiredProperty(p + web + ".client-secret"),
                            URI.create(env.getRequiredProperty(p + web + ".origin") + WebSessions.CALLBACK_PATH)),
                    new OidcWebSessions.Limits(
                            Duration.ofMinutes(env.getRequiredProperty(p + web + ".idle-minutes", Long.class)),
                            Duration.ofHours(env.getRequiredProperty(p + web + ".max-hours", Long.class)),
                            Duration.ofMinutes(env.getRequiredProperty(p + web + ".sign-in-minutes", Long.class)))));
        }
        OidcClient provider = webs.isEmpty() ? null : new HttpOidcClient(new HttpOidcClient.Endpoints(
                env.getRequiredProperty("mikraal.security.issuer"), URI.create(env.getRequiredProperty(p + "authorization-url")),
                URI.create(env.getRequiredProperty(p + "token-url")), URI.create(env.getRequiredProperty(p + "revocation-url")),
                URI.create(env.getRequiredProperty("mikraal.security.jwks"))), json);
        return new OidcWebSessions(webs, provider, identities, new SignInAttempts(db), store, sessions, clock,
                Duration.ofMinutes(env.getProperty(p + "attempt-minutes", Long.class, 60L)));
    }

    @Bean(destroyMethod = "close")
    WebSessionCleanup webSessionCleanup(WebSessions sessions, Environment env) {
        boolean seeding = env.getProperty("mikraal.seed.exit", Boolean.class, false);
        return new WebSessionCleanup(sessions, seeding ? Duration.ZERO
                : Duration.ofMillis(env.getProperty("mikraal.web-session.cleanup-interval-ms", Long.class, 600_000L)));
    }

    @Bean
    Sessions sessions(@Qualifier("accessDb") ModuleDb db, Clock clock) {
        return new SessionsJdbc(db, clock);
    }

    @Bean
    app.mikraal.platform.outbox.EventConsumer linksAndRights(@Qualifier("accessDb") ModuleDb db,
            @Qualifier("accessOutbox") Outbox outbox, Permissions permissions, Clock clock) {
        return new LinksAndRights(db, outbox, permissions, clock);
    }
}
