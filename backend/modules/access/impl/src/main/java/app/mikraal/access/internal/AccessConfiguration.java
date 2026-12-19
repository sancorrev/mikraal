package app.mikraal.access.internal;

import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Terms;
import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.IdentityProvider;
import app.mikraal.access.api.Sessions;
import app.mikraal.platform.db.ModuleDbFactory;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.EventErrors;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.platform.outbox.SchemaRegistry;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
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
            return subject -> {
                throw new IllegalStateException("No identity provider configured (D4)");
            };
        }
        return new KeycloakProvider(url, env.getRequiredProperty("mikraal.idp.keycloak.realm"),
                env.getRequiredProperty("mikraal.idp.keycloak.client"), env.getRequiredProperty("mikraal.idp.keycloak.secret"), json);
    }

    @Bean
    Accounts accounts(@Qualifier("accessDb") ModuleDb db, @Qualifier("accessOutbox") Outbox outbox, Terms terms,
                    IdentityProvider provider, Clock clock) {
        return new AccountsJdbc(db, outbox, terms, provider, clock);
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
