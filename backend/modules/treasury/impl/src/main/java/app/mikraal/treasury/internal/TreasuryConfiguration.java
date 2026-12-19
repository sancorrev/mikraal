package app.mikraal.treasury.internal;

import app.mikraal.platform.db.ModuleDbFactory;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.EventErrors;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.platform.outbox.SchemaRegistry;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.json.JsonMapper;

/** Treasury module. In package 00 it only has its schema, its roles, its outbox and its processed events. */
@Configuration(proxyBeanMethods = false)
class TreasuryConfiguration {

    @Bean(destroyMethod = "close")
    ModuleDb treasuryDb(ModuleDbFactory factory) {
        return factory.createModule("treasury");
    }

    @Bean
    Outbox treasuryOutbox(@Qualifier("treasuryDb") ModuleDb db, SchemaRegistry schemas, EventErrors errors,
                       JsonMapper json, Clock clock) {
        return new Outbox(db, schemas, errors, json, clock);
    }
}
