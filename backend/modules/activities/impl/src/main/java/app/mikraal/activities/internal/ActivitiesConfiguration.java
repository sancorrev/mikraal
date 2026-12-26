package app.mikraal.activities.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.Permissions;
import app.mikraal.activities.api.Notices;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.db.ModuleDbFactory;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.language.TextCatalog;
import app.mikraal.platform.outbox.EventErrors;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.platform.outbox.SchemaRegistry;
import app.mikraal.platform.push.PushChannel;
import java.time.Clock;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import tools.jackson.databind.json.JsonMapper;

/** Activities module. Package 11: notices, the notifications queue and the devices. */
@Configuration(proxyBeanMethods = false)
class ActivitiesConfiguration {

    @Bean(destroyMethod = "close")
    ModuleDb activitiesDb(ModuleDbFactory factory) {
        return factory.createModule("activities");
    }

    @Bean
    Outbox activitiesOutbox(@Qualifier("activitiesDb") ModuleDb db, SchemaRegistry schemas, EventErrors errors,
                       JsonMapper json, Clock clock) {
        return new Outbox(db, schemas, errors, json, clock);
    }

    @Bean
    DevicesJdbc devices(@Qualifier("activitiesDb") ModuleDb db, Clock clock) {
        return new DevicesJdbc(db, clock);
    }

    @Bean(destroyMethod = "close")
    NotificationsJdbc notifications(@Qualifier("activitiesDb") ModuleDb db, DevicesJdbc devices, Accounts accounts,
            Permissions permissions, Groups groups, NoticeAudiences audiences, GroupSource source, PushChannel push,
            EmailChannel email, TextCatalog texts, Clock clock, Environment env) {
        NotificationsJdbc n = new NotificationsJdbc(db, devices, accounts, permissions, groups, audiences, source, push, email,
                texts, clock);
        long ms = env.getProperty("mikraal.activities.notifications.interval-ms", Long.class, 2000L);
        // Not while seeding: that process only loads data and exits.
        if (ms > 0 && !env.getProperty("mikraal.seed.exit", Boolean.class, false)) {
            n.start(Duration.ofMillis(ms));
        }
        return n;
    }

    @Bean
    Notices notices(@Qualifier("activitiesDb") ModuleDb db, @Qualifier("activitiesOutbox") Outbox outbox,
            NotificationsJdbc notifications, NoticeAudiences audiences, Permissions permissions, Clock clock) {
        return new NoticesJdbc(db, outbox, notifications, audiences, permissions, clock);
    }
}
