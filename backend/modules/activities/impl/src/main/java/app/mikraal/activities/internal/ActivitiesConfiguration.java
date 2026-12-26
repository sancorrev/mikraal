package app.mikraal.activities.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.Permissions;
import app.mikraal.activities.api.Notices;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.groups.api.NotificationAudiences;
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

    @Bean
    NotificationPreferencesJdbc notificationPreferences(@Qualifier("activitiesDb") ModuleDb db, Clock clock) {
        return new NotificationPreferencesJdbc(db, clock);
    }

    @Bean(destroyMethod = "close")
    NotificationsJdbc notifications(@Qualifier("activitiesDb") ModuleDb db, DevicesJdbc devices, Accounts accounts,
            Permissions permissions, Groups groups, NoticeAudiences audiences,
            NotificationAudiences recipients, NotificationPreferencesJdbc preferences, GroupSource source, PushChannel push,
            EmailChannel email, TextCatalog texts, Clock clock, Environment env) {
        NotificationsJdbc.Settings settings = new NotificationsJdbc.Settings(
                Duration.ofMillis(env.getProperty("mikraal.activities.notifications.grouping-ms", Long.class,
                        Duration.ofMinutes(3).toMillis())),
                QuietHours.parse(env.getProperty("mikraal.activities.notifications.quiet-hours", "22:00-08:00")));
        NotificationsJdbc n = new NotificationsJdbc(db, devices, accounts, permissions, groups, audiences, recipients,
                preferences, source, push, email, texts, clock, settings);
        long ms = env.getProperty("mikraal.activities.notifications.interval-ms", Long.class, 2000L);
        // Not while seeding: that process only loads data and exits.
        if (ms > 0 && !env.getProperty("mikraal.seed.exit", Boolean.class, false)) {
            n.start(Duration.ofMillis(ms), Duration.ofMillis(env.getProperty("mikraal.activities.notifications.purge-interval-ms",
                    Long.class, Duration.ofHours(1).toMillis())));
        }
        return n;
    }

    @Bean
    AutomaticNotifications automaticNotifications(@Qualifier("activitiesDb") ModuleDb db, NotificationsJdbc notifications,
            NotificationAudiences recipients) {
        return new AutomaticNotifications(db, notifications, recipients);
    }

    @Bean
    Notices notices(@Qualifier("activitiesDb") ModuleDb db, @Qualifier("activitiesOutbox") Outbox outbox,
            NotificationsJdbc notifications, NoticeAudiences audiences, Permissions permissions, Clock clock) {
        return new NoticesJdbc(db, outbox, notifications, audiences, permissions, clock);
    }
}
