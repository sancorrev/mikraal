package app.mikraal.activities.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.Permissions;
import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.CalendarLinks;
import app.mikraal.activities.api.Notices;
import app.mikraal.groups.api.ActivityAuthorizations;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.HealthRecords;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.groups.api.NotificationAudiences;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.db.ModuleDbFactory;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.email.MailboxProviders;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.files.FileLinks;
import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.language.TextCatalog;
import app.mikraal.platform.navigation.Destination;
import app.mikraal.platform.outbox.EventErrors;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.platform.outbox.SchemaRegistry;
import app.mikraal.platform.pending.PendingProvider;
import app.mikraal.platform.push.PushChannel;
import app.mikraal.platform.push.PushEndpoints;
import java.time.Clock;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import tools.jackson.databind.json.JsonMapper;

/**
 * Activities module. Package 11: notices, the board, the notifications queue, the devices and the group's mailbox. Package 12:
 * the group's activities, the families' calendar and who is signed up for each one.
 */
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
    DevicesJdbc devices(@Qualifier("activitiesDb") ModuleDb db, PushEndpoints endpoints, Clock clock) {
        return new DevicesJdbc(db, endpoints, clock);
    }

    @Bean
    NotificationPreferencesJdbc notificationPreferences(@Qualifier("activitiesDb") ModuleDb db, Clock clock) {
        return new NotificationPreferencesJdbc(db, clock);
    }

    @Bean(destroyMethod = "close")
    NotificationsJdbc notifications(@Qualifier("activitiesDb") ModuleDb db, DevicesJdbc devices, Accounts accounts,
            Permissions permissions, Groups groups, NoticeAudiences audiences,
            NotificationAudiences recipients, NotificationPreferencesJdbc preferences, ActivityRelevance activities, GroupSource source,
            PushChannel push, EmailChannel email, GroupMailbox mailbox, TextCatalog texts, Clock clock, Environment env) {
        NotificationsJdbc.Settings settings = new NotificationsJdbc.Settings(
                Duration.ofMillis(env.getProperty("mikraal.activities.notifications.grouping-ms", Long.class,
                        Duration.ofMinutes(3).toMillis())),
                QuietHours.parse(env.getProperty("mikraal.activities.notifications.quiet-hours", "22:00-08:00")));
        NotificationsJdbc n = new NotificationsJdbc(db, devices, accounts, permissions, groups, audiences, recipients,
                preferences, activities, source, push, email, mailbox, texts, clock, settings);
        long ms = env.getProperty("mikraal.activities.notifications.interval-ms", Long.class, 2000L);
        // Not while seeding: that process only loads data and exits.
        if (ms > 0 && !env.getProperty("mikraal.seed.exit", Boolean.class, false)) {
            n.start(Duration.ofMillis(ms), Duration.ofMillis(env.getProperty("mikraal.activities.notifications.purge-interval-ms",
                    Long.class, Duration.ofHours(1).toMillis())));
        }
        return n;
    }

    // --- Package 14 ---

    @Bean
    ActivitiesExporter activitiesExporter(@Qualifier("activitiesDb") ModuleDb db, NotificationPreferencesJdbc preferences) {
        return new ActivitiesExporter(db, preferences);
    }

    @Bean
    ActivitiesEraser activitiesEraser(@Qualifier("activitiesDb") ModuleDb db, app.mikraal.platform.personaldata.Retention retention) {
        return new ActivitiesEraser(db, retention);
    }

    @Bean
    SignupsAfterWithdrawal signupsAfterWithdrawal(@Qualifier("activitiesDb") ModuleDb db) {
        return new SignupsAfterWithdrawal(db);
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

    @Bean
    GroupMailbox groupMailbox(@Qualifier("activitiesDb") ModuleDb db, MailboxProviders providers, FieldEncryption encryption,
            Permissions permissions, Groups groups, Audit audit, Clock clock) {
        return new GroupMailbox(db, providers, encryption, permissions, groups, audit, clock);
    }

    @Bean
    AnnouncementFilesJdbc announcementFiles(@Qualifier("activitiesDb") ModuleDb db, FileStore store, FieldEncryption encryption,
            GroupSource source, Clock clock) {
        return new AnnouncementFilesJdbc(db, store, encryption, source, clock);
    }

    @Bean(destroyMethod = "close")
    AnnouncementsJdbc announcements(@Qualifier("activitiesDb") ModuleDb db, @Qualifier("activitiesOutbox") Outbox outbox,
            NotificationsJdbc notifications, AnnouncementFilesJdbc files, NoticeAudiences audiences, Groups groups,
            Permissions permissions, FileLinks links, GroupSource source, Clock clock, Environment env) {
        AnnouncementsJdbc a = new AnnouncementsJdbc(db, outbox, notifications, files, audiences, groups, permissions, links, source, clock);
        long ms = env.getProperty("mikraal.activities.board.interval-ms", Long.class, 30000L);
        if (ms > 0 && !env.getProperty("mikraal.seed.exit", Boolean.class, false)) {
            a.start(Duration.ofMillis(ms));
        }
        return a;
    }

    @Bean
    PendingProvider boardPending(AnnouncementsJdbc announcements) {
        return new BoardPendingProvider(announcements);
    }

    // --- Package 12 ---

    @Bean
    ActivityData activityData(@Qualifier("activitiesDb") ModuleDb db) {
        return new ActivityData(db);
    }

    @Bean
    ActivityFollowers activityFollowers(NoticeAudiences groups, Permissions permissions) {
        return new ActivityFollowers(groups, permissions);
    }

    @Bean
    ActivityWorkers activityWorkers(NoticeAudiences groups, Permissions permissions) {
        return new ActivityWorkers(groups, permissions);
    }

    @Bean
    SignupData signupData(@Qualifier("activitiesDb") ModuleDb db, Clock clock) {
        return new SignupData(db, clock);
    }

    @Bean
    ActivityRelevance activityRelevance(ActivityData data, SignupData signups, NoticeAudiences audiences, Groups groups, Clock clock) {
        return new ActivityRelevance(data, signups, audiences, groups, clock);
    }

    @Bean
    ActivityNews activityNews(NotificationsJdbc notifications, NoticeAudiences audiences) {
        return new ActivityNews(notifications, audiences);
    }

    @Bean
    SignupBook signupBook(@Qualifier("activitiesDb") ModuleDb db, SignupData data, ActivityNews news,
            @Qualifier("activitiesOutbox") Outbox outbox, Clock clock) {
        return new SignupBook(db, data, news, outbox, clock);
    }

    @Bean
    ActivityRemindersJdbc activityReminders(@Qualifier("activitiesDb") ModuleDb db, ActivityData data, SignupData signups,
            ActivityWorkers workers, ActivityNews news, NoticeAudiences audiences, Groups groups, Clock clock) {
        return new ActivityRemindersJdbc(db, data, signups, workers, news, audiences, groups, clock);
    }

    @Bean
    ActivitiesPendingProvider activitiesPending(@Qualifier("activitiesDb") ModuleDb db, ActivityData data, SignupData signups,
            ActivityFollowers followers, Groups groups, Clock clock) {
        return new ActivitiesPendingProvider(db, data, signups, followers, groups, clock);
    }

    @Bean
    Activities activities(@Qualifier("activitiesDb") ModuleDb db, @Qualifier("activitiesOutbox") Outbox outbox, ActivityData data,
            SignupData signups, SignupBook book, ActivityNews news, ActivityFollowers followers, ActivityWorkers workers,
            NoticeAudiences audiences, Groups groups, ActivityAuthorizations authorizations, Clock clock) {
        return new ActivitiesJdbc(db, outbox, data, signups, book, news, followers, workers, audiences, groups, authorizations, clock);
    }

    @Bean
    ActivitySignupsJdbc activitySignups(@Qualifier("activitiesDb") ModuleDb db, ActivityData data, SignupData signups, SignupBook book,
            ActivityFollowers followers, ActivityWorkers workers, Permissions permissions, NoticeAudiences audiences, Groups groups,
            HealthRecords health, ActivityAuthorizations authorizations, Clock clock) {
        return new ActivitySignupsJdbc(db, data, signups, book, followers, workers, permissions, audiences, groups, health, authorizations, clock);
    }

    @Bean(destroyMethod = "close")
    ActivityOffersTask activityOffers(ActivitySignupsJdbc signups, GroupSource source, Environment env) {
        ActivityOffersTask t = new ActivityOffersTask(signups, source);
        long ms = env.getProperty("mikraal.activities.offers.interval-ms", Long.class, 30000L);
        if (ms > 0 && !env.getProperty("mikraal.seed.exit", Boolean.class, false)) {
            t.start(Duration.ofMillis(ms));
        }
        return t;
    }

    // --- The treasury module (package 13) ---

    @Bean
    app.mikraal.activities.api.ActivityCharges activityCharges(@Qualifier("activitiesDb") ModuleDb db, ActivityData activities, SignupData signups) {
        return new ActivityChargesJdbc(db, activities, signups);
    }

    @Bean
    SettledSignups settledSignups(@Qualifier("activitiesDb") ModuleDb db, Clock clock) {
        return new SettledSignups(db, clock);
    }

    @Bean
    WithdrawnMembers withdrawnMembers(@Qualifier("activitiesDb") ModuleDb db, ActivitySignupsJdbc signups) {
        return new WithdrawnMembers(db, signups);
    }

    @Bean
    CalendarLinks calendarLinks(@Qualifier("activitiesDb") ModuleDb db, Activities activities, ActivityFollowers followers, Groups groups,
            Clock clock) {
        return new CalendarLinksJdbc(db, activities, followers, groups, clock);
    }

    // --- The kraal web's menu (package 01): each list says who opens it ---

    @Bean
    Destination activitiesDestination() {
        return new Destination("activities", 60, ActivityWorkers.LIST);
    }

    @Bean
    Destination activitiesNoticesDestination() {
        return new Destination("communication", 50, NoticesJdbc.SENT);
    }

    @Bean
    Destination activitiesAnnouncementsDestination() {
        return new Destination("communication", 50, AnnouncementsJdbc.WRITTEN);
    }
}
