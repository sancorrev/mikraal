package app.mikraal.groups.internal;

import app.mikraal.platform.db.ModuleDbFactory;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.navigation.Destination;
import app.mikraal.platform.personaldata.PersonalDataEraser;
import app.mikraal.platform.personaldata.PersonalDataExporter;
import app.mikraal.platform.personaldata.Retention;
import app.mikraal.platform.personaldata.WithdrawalEffect;
import app.mikraal.platform.tasks.PeriodicTask;
import org.springframework.beans.factory.ObjectProvider;
import app.mikraal.platform.outbox.EventErrors;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.platform.outbox.SchemaRegistry;
import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.Permissions;
import app.mikraal.groups.api.Roster;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Invitations;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.platform.outbox.Dispatcher;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.env.Environment;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.json.JsonMapper;

@Configuration(proxyBeanMethods = false)
class GroupsConfiguration {

    @Bean(destroyMethod = "close")
    ModuleDb groupsDb(ModuleDbFactory factory) {
        return factory.createModule("groups");
    }

    @Bean
    Outbox groupsOutbox(@Qualifier("groupsDb") ModuleDb db, SchemaRegistry schemas, EventErrors errors,
                       JsonMapper json, Clock clock) {
        return new Outbox(db, schemas, errors, json, clock);
    }

    // --- Package 03 ---

    @Bean
    Reads groupsReads(@Qualifier("groupsDb") ModuleDb db, Clock clock) {
        return new Reads(db, clock);
    }

    @Bean
    ApplyNow groupsApplyNow(ObjectProvider<Dispatcher> dispatcher) {
        return new ApplyNow(dispatcher);
    }

    @Bean
    GuardianRights groupsGuardianRights(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox,
                                     Reads reads, Accounts accounts, Permissions permissions, ApplyNow apply) {
        return new GuardianRights(db, outbox, reads, accounts, permissions, apply);
    }

    @Bean
    Families families(@Qualifier("groupsDb") ModuleDb db, Reads reads, Accounts accounts, Permissions permissions,
                      GuardianRights rights) {
        return new FamiliesJdbc(db, reads, accounts, permissions, rights);
    }

    @Bean
    FamilyAppLinks familyAppLinks(Environment env) {
        return new FamilyAppLinks(env.getRequiredProperty("mikraal.groups.family-app-origin"));
    }

    @Bean
    InvitationsJdbc invitations(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox,
                                  Reads reads, Accounts accounts, Permissions permissions, EmailChannel email,
                                  app.mikraal.platform.language.TextCatalog texts, FamilyAppLinks links, ApplyNow apply) {
        return new InvitationsJdbc(db, outbox, reads, accounts, permissions, email, texts, links, apply);
    }

    @Bean
    Roster roster(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox, Reads reads,
                Accounts accounts, Permissions permissions, GuardianRights rights, InvitationsJdbc invitations,
                DocumentData documentData) {
        return new RosterJdbc(db, outbox, reads, accounts, permissions, rights, invitations, documentData);
    }

    // --- Package 04 ---

    @Bean
    ApplicantAccess groupsApplicantAccess(@Qualifier("groupsDb") ModuleDb db) {
        return new ApplicantAccess(db);
    }

    @Bean
    Applications groupsApplications(@Qualifier("groupsDb") ModuleDb db, JsonMapper json) {
        return new Applications(db, json);
    }

    @Bean
    PublicProfiles publicGroups(@Qualifier("groupsDb") ModuleDb db, Reads reads, ApplicantAccess access,
                                  JsonMapper json, Clock clock) {
        return new PublicProfiles(db, reads, access, new Limits(clock), json);
    }

    @Bean
    EnrollmentsJdbc enrollments(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox, Reads reads,
                                Applications applications, ApplicantAccess access, InvitationsJdbc invitations) {
        return new EnrollmentsJdbc(db, outbox, reads, applications, access, invitations);
    }

    @Bean
    app.mikraal.groups.api.EnrollmentManagement enrollmentManagement(@Qualifier("groupsDb") ModuleDb db,
            @Qualifier("groupsOutbox") Outbox outbox, Reads reads, Applications applications, Accounts accounts,
            Permissions permissions, InvitationsJdbc invitations, ApplyNow apply) {
        return new EnrollmentManagementJdbc(db, outbox, reads, applications, accounts, permissions, invitations, apply);
    }

    @Bean
    app.mikraal.groups.api.EnrollmentSettings enrollmentSettings(@Qualifier("groupsDb") ModuleDb db, Reads reads,
                                                                    Permissions permissions, PublicProfiles records,
                                                                    FamilyAppLinks links) {
        return new SettingsJdbc(db, reads, permissions, records, links);
    }

    @Bean(destroyMethod = "close")
    ComingOfAge comingOfAge(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox,
                                  Reads reads, GroupSource groups, Environment env) {
        ComingOfAge m = new ComingOfAge(db, outbox, reads, groups);
        long ms = env.getProperty("mikraal.groups.coming-of-age.interval-ms", Long.class, Duration.ofHours(1).toMillis());
        if (ms > 0) {
            m.start(Duration.ofMillis(ms));
        }
        return m;
    }

    // --- Package 05 ---

    @Bean
    DocumentData groupsDocumentData(@Qualifier("groupsDb") ModuleDb db, Reads reads, SignatureData signatures) {
        return new DocumentData(db, reads, signatures);
    }

    @Bean
    DocumentAccess groupsDocumentAccess(Reads reads, Accounts accounts, Permissions permissions) {
        return new DocumentAccess(reads, accounts, permissions);
    }

    @Bean(destroyMethod = "close")
    DocumentFilesJdbc documentFiles(@Qualifier("groupsDb") ModuleDb db, Reads reads, DocumentData data, DocumentAccess access,
                                    app.mikraal.platform.files.FileStore store,
                                    app.mikraal.platform.encryption.FieldEncryption encryption,
                                    app.mikraal.platform.files.FileLinks links, app.mikraal.platform.audit.Audit audit,
                                    GroupSource groups, java.time.Clock clock, Environment env) {
        DocumentFilesJdbc f = new DocumentFilesJdbc(db, reads, data, access, store, encryption, links, audit, groups, clock);
        long ms = env.getProperty("mikraal.groups.unsent-uploads.interval-ms", Long.class, Duration.ofHours(1).toMillis());
        if (ms > 0) {
            f.start(Duration.ofMillis(ms));
        }
        return f;
    }

    @Bean
    app.mikraal.groups.api.Documents documents(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox,
                                                Reads reads, DocumentData data, DocumentAccess access, DocumentFilesJdbc files,
                                                SignatureData signatures, Permissions permissions) {
        return new DocumentsJdbc(db, outbox, reads, data, access, files, signatures, permissions);
    }

    @Bean
    app.mikraal.groups.api.DocumentReview documentReview(@Qualifier("groupsDb") ModuleDb db,
            @Qualifier("groupsOutbox") Outbox outbox, Reads reads, DocumentData data, DocumentAccess access,
            DocumentFilesJdbc files, Permissions permissions, SignatureData signatures, ConsentTexts consents, Entrances entrances) {
        return new DocumentReviewJdbc(db, outbox, reads, data, access, files, permissions, entrances, signatures, consents);
    }

    // --- Package 06 ---

    @Bean
    SignatureData groupsSignatureData(@Qualifier("groupsDb") ModuleDb db, Reads reads) {
        return new SignatureData(db, reads);
    }

    /** The shipped texts to sign; with a BORRADOR text the backend does not start unless drafts are allowed (D6). */
    @Bean
    ConsentTexts groupsConsentTexts(org.springframework.core.io.ResourceLoader loader, Environment env) {
        return ConsentTexts.load(loader.getResource(env.getProperty("mikraal.groups.consents.samples",
                        "classpath:legal/consents/samples.yaml")),
                env.getProperty("mikraal.groups.consents.allow-draft", Boolean.class, false));
    }

    @Bean
    SignatureCopies groupsSignatureCopies(@Qualifier("groupsDb") ModuleDb db, Reads reads, SignatureData signatures) {
        return new SignatureCopies(db, reads, signatures);
    }

    @Bean
    SignaturesJdbc signatures(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox,
            Reads reads, DocumentData data, DocumentAccess access, SignatureData signatures, SignatureCopies copies) {
        return new SignaturesJdbc(db, outbox, reads, data, access, signatures, copies);
    }

    // --- Package 12 ---

    @Bean
    app.mikraal.groups.api.ActivityAuthorizations activityAuthorizations(@Qualifier("groupsDb") ModuleDb db, Reads reads,
            DocumentData types, SignatureData data, SignaturesJdbc signatures, ConsentTexts texts) {
        return new ActivityAuthorizationsJdbc(db, reads, types, data, signatures, texts);
    }

    // --- Package 07 ---

    @Bean
    app.mikraal.groups.api.HealthRecords healthRecords(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox,
            Reads reads, DocumentData data, DocumentAccess access, Accounts accounts, Permissions permissions,
            app.mikraal.platform.encryption.FieldEncryption encryption, app.mikraal.platform.audit.Audit audit,
            ConsentTexts texts, JsonMapper json) {
        return new HealthRecordsJdbc(db, outbox, reads, data, access, accounts, permissions, encryption, new FilledHealthRecords(db, encryption),
                audit, texts, json);
    }

    // --- Package 08 ---

    @Bean
    app.mikraal.groups.api.MemberDataChanges memberDataChanges(@Qualifier("groupsDb") ModuleDb db,
            @Qualifier("groupsOutbox") Outbox outbox, Reads reads, DocumentAccess access, Permissions permissions, JsonMapper json) {
        return new MemberDataChangesJdbc(db, outbox, reads, access, permissions, json);
    }

    @Bean
    UpdatePeriodsJdbc updatePeriods(@Qualifier("groupsDb") ModuleDb db,
            @Qualifier("groupsOutbox") Outbox outbox, Reads reads, DocumentAccess access, Accounts accounts,
            Permissions permissions, app.mikraal.platform.audit.Audit audit,
            app.mikraal.platform.encryption.FieldEncryption encryption, JsonMapper json) {
        return new UpdatePeriodsJdbc(db, outbox, reads, access, accounts, permissions, audit,
                new FilledHealthRecords(db, encryption), json);
    }

    // --- Package 10: planning the next round and opening its renewal ---

    @Bean
    RoundsJdbc rounds(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox,
            Reads reads, DocumentAccess access, Permissions permissions, PublicProfiles profiles) {
        return new RoundsJdbc(db, outbox, reads, access, permissions, profiles);
    }

    @Bean
    WithdrawalsJdbc withdrawals(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox,
            Reads reads, DocumentAccess access, Permissions permissions, ApplyNow apply) {
        return new WithdrawalsJdbc(db, outbox, reads, access, permissions, apply);
    }

    /** By default every five minutes: that is how long after midnight a new round or a withdrawal may take effect. */
    @Bean(destroyMethod = "close")
    RoundTurnoverTask roundTurnover(@Qualifier("groupsDb") ModuleDb db, RoundsJdbc rounds, WithdrawalsJdbc withdrawals,
            GroupSource groups, Environment env) {
        RoundTurnoverTask t = new RoundTurnoverTask(db, rounds, withdrawals, groups);
        long ms = env.getProperty("mikraal.groups.round-turnover.interval-ms", Long.class, Duration.ofMinutes(5).toMillis());
        if (ms > 0) {
            t.start(Duration.ofMillis(ms));
        }
        return t;
    }

    // --- Package 10: the families' renewal and its tracking ---

    @Bean
    RenewalsJdbc renewals(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox, Reads reads,
            DocumentData data, DocumentAccess access, Permissions permissions, app.mikraal.platform.audit.Audit audit,
            SignatureData signatureData, SignaturesJdbc signatures, RoundsJdbc rounds, Accounts accounts,
            JsonMapper json) {
        return new RenewalsJdbc(db, outbox, reads, data, access, permissions, audit, signatureData, signatures, rounds,
                new RenewalReminders(db, outbox, reads, accounts), json);
    }

    @Bean
    PendingProviders.RenewalProvider groupsRenewalPending(RenewalsJdbc renewals, RoundsJdbc rounds) {
        return new PendingProviders.RenewalProvider(renewals, rounds);
    }

    @Bean
    app.mikraal.platform.pending.ReviewQueueProvider groupsNotContinuingQueue(RenewalsJdbc renewals, Permissions permissions) {
        return new ReviewQueues.NotContinuingQueue(renewals, permissions);
    }

    // --- Package 14: rights over one's data ---

    @Bean
    GroupsExporter groupsExporter(@Qualifier("groupsDb") ModuleDb db, Families families, app.mikraal.groups.api.Documents documents,
            app.mikraal.groups.api.DocumentFiles files, app.mikraal.groups.api.HealthRecords health,
            app.mikraal.groups.api.MemberDataChanges changes, EnrollmentsJdbc enrollments) {
        return new GroupsExporter(db, families, documents, files, health, changes, enrollments);
    }

    @Bean
    DataExportsJdbc dataExports(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox, Families families,
            app.mikraal.groups.api.Groups groups, ObjectProvider<PersonalDataExporter> exporters, app.mikraal.platform.files.FileStore store,
            app.mikraal.platform.encryption.FieldEncryption encryption, app.mikraal.platform.audit.Audit audit, GroupSource source,
            app.mikraal.platform.language.TextCatalog texts, JsonMapper json, Clock clock, Environment env) {
        return new DataExportsJdbc(db, outbox, families, groups, exporters, new DataExportDocument(texts, json), store, encryption, audit, source,
                json, clock, new DataExportsJdbc.Settings(Duration.ofHours(copyAvailableHours(env)),
                        env.getProperty("mikraal.privacy.export.max-file-bytes", Long.class, 41_943_040L)));
    }

    private static int copyAvailableHours(Environment env) {
        return env.getProperty("mikraal.privacy.export.available-hours", Integer.class, 72);
    }

    @Bean
    RightsRequestsJdbc rightsRequests(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox, Reads reads,
            DocumentAccess access, Permissions permissions, Families families, WithdrawalsJdbc withdrawals, GroupSource groups,
            ObjectProvider<PersonalDataEraser> erasers, ObjectProvider<WithdrawalEffect> effects,
            app.mikraal.platform.encryption.FieldEncryption encryption, app.mikraal.platform.audit.Audit audit, Retention retention, JsonMapper json,
            Environment env) {
        String p = "mikraal.privacy.";
        return new RightsRequestsJdbc(db, outbox, reads, access, permissions, families, withdrawals, groups, erasers, effects,
                new BlockedIdentities(db, reads, encryption, retention, json), audit, retention,
                new RightsRequestsJdbc.Settings(env.getProperty(p + "answer-within-months", Integer.class, 1),
                        env.getProperty(p + "warn-days-before", Integer.class, 7),
                        Duration.ofHours(env.getProperty(p + "erasure-grace-hours", Long.class, 24L)), copyAvailableHours(env),
                        env.getProperty(p + "draft", Boolean.class, true)));
    }

    @Bean
    GroupsEraser groupsEraser(@Qualifier("groupsDb") ModuleDb db, Reads reads, app.mikraal.platform.files.FileStore store, DataExportsJdbc exports,
            Permissions permissions, GroupSource groups, Retention retention) {
        return new GroupsEraser(db, reads, store, exports, permissions, groups, retention);
    }

    @Bean
    app.mikraal.groups.api.AccountImpact accountImpact(@Qualifier("groupsDb") ModuleDb db, Reads reads, Families families,
            app.mikraal.groups.api.Groups groups, Accounts accounts, WithdrawalsJdbc withdrawals) {
        return new AccountImpactJdbc(db, reads, families, groups, accounts, withdrawals);
    }

    @Bean(destroyMethod = "close")
    PeriodicTask dataExportsTask(DataExportsJdbc exports, Environment env) {
        return new PeriodicTask("data-exports", every(env, "mikraal.privacy.export.interval-ms", 3_000L), exports::work);
    }

    @Bean(destroyMethod = "close")
    PeriodicTask rightsRequestsTask(RightsRequestsJdbc requests, Environment env) {
        return new PeriodicTask("rights-requests", every(env, "mikraal.privacy.requests.interval-ms", 300_000L), requests::review);
    }

    /** Not while seeding: that process only loads data and exits. */
    private static Duration every(Environment env, String property, long byDefault) {
        return env.getProperty("mikraal.seed.exit", Boolean.class, false) ? Duration.ZERO
                : Duration.ofMillis(env.getProperty(property, Long.class, byDefault));
    }

    @Bean
    app.mikraal.platform.pending.ReviewQueueProvider groupsRightsQueue(@Qualifier("groupsDb") ModuleDb db, Permissions permissions) {
        return new ReviewQueues.RightsQueue(db, permissions);
    }

    @Bean
    Destination groupsRightsDestination() {
        return new Destination("applications", 10, RightsRequestsJdbc.INBOX);
    }

    // --- Package 11: who receives a section's notices ---

    @Bean
    app.mikraal.groups.api.NoticeAudiences noticeAudiences(@Qualifier("groupsDb") ModuleDb db, Reads reads, Accounts accounts,
            DocumentAccess access) {
        return new NoticeAudiencesJdbc(db, reads, accounts, access);
    }

    @Bean
    app.mikraal.groups.api.BillableMembers billableMembers(@Qualifier("groupsDb") ModuleDb db, Reads reads) {
        return new BillableMembersJdbc(db, reads);
    }

    @Bean
    app.mikraal.groups.api.NotificationAudiences notificationAudiences(@Qualifier("groupsDb") ModuleDb db, Reads reads,
            Accounts accounts, DocumentData documents, RenewalsJdbc renewals, UpdatePeriodsJdbc periods) {
        return new NotificationAudiencesJdbc(db, reads, accounts, documents, renewals, periods);
    }

    /** Every hour: what it finds is told once, so running it more often changes nothing. */
    @Bean(destroyMethod = "close")
    FamilyRemindersTask familyReminders(@Qualifier("groupsDb") ModuleDb db, @Qualifier("groupsOutbox") Outbox outbox,
            Reads reads, DocumentData documents, RenewalsJdbc renewals, UpdatePeriodsJdbc periods, GroupSource groups,
            Environment env) {
        FamilyRemindersTask t = new FamilyRemindersTask(db, outbox, reads, documents, renewals, periods, groups);
        long ms = env.getProperty("mikraal.groups.reminders.interval-ms", Long.class, Duration.ofHours(1).toMillis());
        if (ms > 0) {
            t.start(Duration.ofMillis(ms));
        }
        return t;
    }

    // --- Package 09: the family's pending items, one provider per area ---
    // Each bean is declared with its own class, not with PendingProvider: that is how its HomeFirstRead, if any, is found.

    @Bean
    app.mikraal.groups.api.HomeReadAhead homeReadAhead(@Qualifier("groupsDb") ModuleDb db, Reads reads,
            app.mikraal.groups.api.Groups groups, DocumentAccess access, List<HomeFirstRead> areas) {
        return new HomeReads(db, reads, groups, access, areas);
    }

    @Bean
    PendingProviders.DocumentsProvider groupsDocumentsPending(@Qualifier("groupsDb") ModuleDb db, Reads reads,
            DocumentData data, DocumentAccess access, Permissions permissions) {
        return new PendingProviders.DocumentsProvider(db, reads, data, access, permissions);
    }

    @Bean
    PendingProviders.HealthProvider groupsHealthPending(@Qualifier("groupsDb") ModuleDb db, Reads reads,
            DocumentAccess access, Permissions permissions) {
        return new PendingProviders.HealthProvider(db, reads, access, permissions);
    }

    @Bean
    PendingProviders.DataChangesProvider groupsDataChangesPending(@Qualifier("groupsDb") ModuleDb db, Reads reads,
            DocumentAccess access, Permissions permissions) {
        return new PendingProviders.DataChangesProvider(db, reads, access, permissions);
    }

    @Bean
    PendingProviders.EnrollmentsProvider groupsEnrollmentsPending(EnrollmentsJdbc enrollments) {
        return new PendingProviders.EnrollmentsProvider(enrollments);
    }

    @Bean
    PendingProviders.UpdatePeriodsProvider groupsUpdatePeriodsPending(UpdatePeriodsJdbc periods) {
        return new PendingProviders.UpdatePeriodsProvider(periods);
    }

    // --- Package 09: what waits for a decision of a kraal person, one provider per inbox ---

    @Bean
    app.mikraal.platform.pending.ReviewQueueProvider groupsEnrollmentsQueue(@Qualifier("groupsDb") ModuleDb db,
            Permissions permissions) {
        return new ReviewQueues.EnrollmentsQueue(db, permissions, ReviewQueues.EnrollmentsQueue.SUBMITTED);
    }

    @Bean
    app.mikraal.platform.pending.ReviewQueueProvider groupsWaitlistQueue(@Qualifier("groupsDb") ModuleDb db,
            Permissions permissions) {
        return new ReviewQueues.EnrollmentsQueue(db, permissions, ReviewQueues.EnrollmentsQueue.WAITLISTED);
    }

    @Bean
    app.mikraal.platform.pending.ReviewQueueProvider groupsLinkRequestsQueue(@Qualifier("groupsDb") ModuleDb db,
            Permissions permissions) {
        return new ReviewQueues.LinkRequestsQueue(db, permissions);
    }

    @Bean
    app.mikraal.platform.pending.ReviewQueueProvider groupsDocumentsQueue(@Qualifier("groupsDb") ModuleDb db,
            DocumentAccess access) {
        return new ReviewQueues.DocumentsQueue(db, access);
    }

    @Bean
    app.mikraal.platform.pending.ReviewQueueProvider groupsHealthQueue(@Qualifier("groupsDb") ModuleDb db,
            Permissions permissions) {
        return new ReviewQueues.HealthQueue(db, permissions);
    }

    @Bean
    app.mikraal.platform.pending.ReviewQueueProvider groupsDataChangesQueue(@Qualifier("groupsDb") ModuleDb db,
            Permissions permissions) {
        return new ReviewQueues.DataChangesQueue(db, permissions);
    }

    // --- The kraal web's menu (package 01): each list says who opens it ---

    @Bean
    Entrances groupsEntrances(@Qualifier("groupsDb") ModuleDb db, Permissions permissions) {
        return new Entrances(db, permissions);
    }

    @Bean
    app.mikraal.groups.api.KraalWorkspace kraalWorkspace(@Qualifier("groupsDb") ModuleDb db, Reads reads, DocumentAccess access,
            Entrances entrances, List<Destination> destinations) {
        return new KraalWorkspaceJdbc(db, reads, access, entrances, destinations);
    }

    @Bean
    Destination groupsEnrollmentsDestination() {
        return new Destination("applications", 10, EnrollmentScope.INBOX);
    }

    @Bean
    Destination groupsChangesDestination() {
        return new Destination("applications", 10, DocumentReviewJdbc.INBOX);
    }

    @Bean
    Destination groupsRosterDestination() {
        return new Destination("roster", 20, RosterJdbc.LIST);
    }

    @Bean
    Destination groupsFamiliesDestination() {
        return new Destination("families", 30, EnrollmentManagementJdbc.FAMILIES);
    }

    @Bean
    Destination groupsDocumentsDestination() {
        return new Destination("documents", 40, DocumentReviewJdbc.TYPES);
    }

    @Bean
    Destination groupsSettingsDestination() {
        return new Destination("settings", 80, SettingsJdbc.SETTINGS);
    }
}
