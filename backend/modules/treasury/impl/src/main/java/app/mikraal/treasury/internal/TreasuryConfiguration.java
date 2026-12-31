package app.mikraal.treasury.internal;

import app.mikraal.access.api.Permissions;
import app.mikraal.activities.api.ActivityCharges;
import app.mikraal.groups.api.BillableMembers;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.db.ModuleDbFactory;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.files.FileLinks;
import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.language.TextCatalog;
import app.mikraal.platform.navigation.Destination;
import app.mikraal.platform.outbox.EventErrors;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.platform.outbox.SchemaRegistry;
import java.time.Clock;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import tools.jackson.databind.json.JsonMapper;

/** Treasury module (package 13). */
@Configuration(proxyBeanMethods = false)
class TreasuryConfiguration {

    @Bean(destroyMethod = "close")
    ModuleDb treasuryDb(ModuleDbFactory factory) {
        return factory.createModule("treasury");
    }

    @Bean
    Outbox treasuryOutbox(@Qualifier("treasuryDb") ModuleDb db, SchemaRegistry schemas, EventErrors errors, JsonMapper json, Clock clock) {
        return new Outbox(db, schemas, errors, json, clock);
    }

    @Bean
    TreasuryAccess treasuryAccess(Permissions permissions, NoticeAudiences people, Groups groups, Clock clock) {
        return new TreasuryAccess(permissions, people, groups, clock);
    }

    @Bean
    PaymentData paymentData(@Qualifier("treasuryDb") ModuleDb db) {
        return new PaymentData(db);
    }

    @Bean
    Receipts receipts(@Qualifier("treasuryDb") ModuleDb db, FieldEncryption encryption, TextCatalog texts, JsonMapper json, Clock clock) {
        return new Receipts(db, encryption, texts, json, clock);
    }

    @Bean
    PaymentBook paymentBook(@Qualifier("treasuryDb") ModuleDb db, PaymentData data, Receipts receipts,
            @Qualifier("treasuryOutbox") Outbox outbox, Clock clock) {
        return new PaymentBook(db, data, receipts, outbox, clock);
    }

    @Bean
    ProofFiles proofFiles(@Qualifier("treasuryDb") ModuleDb db, PaymentData data, TreasuryAccess access, FileStore store,
            FieldEncryption encryption, FileLinks links, Clock clock) {
        return new ProofFiles(db, data, access, store, encryption, links, clock);
    }

    @Bean
    TreasurySettingsJdbc treasurySettings(@Qualifier("treasuryDb") ModuleDb db, TreasuryAccess access,
            @Qualifier("treasuryOutbox") Outbox outbox, Audit audit, Clock clock) {
        return new TreasurySettingsJdbc(db, access, outbox, audit, clock);
    }

    @Bean
    FamilyPaymentsJdbc familyPayments(@Qualifier("treasuryDb") ModuleDb db, PaymentData data, PaymentBook book, ProofFiles files,
            Receipts receipts, TreasurySettingsJdbc settings, TreasuryAccess access, BillableMembers groups, NoticeAudiences people, Clock clock) {
        return new FamilyPaymentsJdbc(db, data, book, files, receipts, settings, access, groups, people, clock);
    }

    @Bean
    PaymentManagementJdbc paymentManagement(@Qualifier("treasuryDb") ModuleDb db, PaymentData data, PaymentBook book, ProofFiles files,
            Receipts receipts, TreasurySettingsJdbc settings, TreasuryAccess access, BillableMembers groups, NoticeAudiences people, Audit audit,
            Clock clock) {
        return new PaymentManagementJdbc(db, data, book, files, receipts, settings, access, groups, people, audit, clock);
    }

    // --- Who has paid, and what came in and was spent (package 17) ---

    @Bean
    Sources paymentSources(@Qualifier("treasuryDb") ModuleDb db) {
        return new Sources(db);
    }

    @Bean
    PaymentControlJdbc paymentControl(@Qualifier("treasuryDb") ModuleDb db, PaymentData data, PaymentBook book, Sources sources,
            PaymentManagementJdbc payments, TreasuryAccess access, BillableMembers groups, NoticeAudiences people, BoardFile file, Audit audit, Clock clock) {
        return new PaymentControlJdbc(db, data, book, sources, payments, access, groups, people, file, audit, clock);
    }

    @Bean
    BoardFile boardFile(TextCatalog texts) {
        return new BoardFile(texts);
    }

    @Bean
    LedgerJdbc ledger(@Qualifier("treasuryDb") ModuleDb db, Sources sources, TreasuryAccess access, BillableMembers groups, Clock clock) {
        return new LedgerJdbc(db, sources, access, groups, clock);
    }

    // --- Fees and plans ---

    @Bean
    FeeBook feeBook(@Qualifier("treasuryDb") ModuleDb db, PaymentData data, PaymentBook book, TreasurySettingsJdbc settings, BillableMembers groups,
            @Qualifier("treasuryOutbox") Outbox outbox, Clock clock) {
        return new FeeBook(db, data, book, settings, groups, outbox, clock);
    }

    @Bean
    FeesJdbc fees(@Qualifier("treasuryDb") ModuleDb db, FeeBook book, TreasurySettingsJdbc settings, TreasuryAccess access, BillableMembers groups,
            NoticeAudiences people, Clock clock) {
        return new FeesJdbc(db, book, settings, access, groups, people, clock);
    }

    @Bean
    PaymentPlansJdbc paymentPlans(@Qualifier("treasuryDb") ModuleDb db, FeeBook book, TreasurySettingsJdbc settings, TreasuryAccess access,
            BillableMembers groups, PaymentManagementJdbc payments, Clock clock) {
        return new PaymentPlansJdbc(db, book, settings, access, groups, payments, clock);
    }

    // --- Orders (package 15) ---

    @Bean
    OrderBook orderBook(@Qualifier("treasuryDb") ModuleDb db, PaymentData data, PaymentBook book, Clock clock) {
        return new OrderBook(db, data, book, clock);
    }

    @Bean
    OrderFormsJdbc orderForms(@Qualifier("treasuryDb") ModuleDb db, OrderBook book, TreasurySettingsJdbc settings, TreasuryAccess access,
            BillableMembers groups, NoticeAudiences people, PaymentManagementJdbc payments) {
        return new OrderFormsJdbc(db, book, settings, access, groups, people, payments);
    }

    @Bean
    FamilyOrdersJdbc familyOrders(@Qualifier("treasuryDb") ModuleDb db, OrderBook book, TreasurySettingsJdbc settings, TreasuryAccess access) {
        return new FamilyOrdersJdbc(db, book, settings, access);
    }

    // --- What other modules tell, and what it does on its own ---

    @Bean
    ActivityPayments activityPayments(@Qualifier("treasuryDb") ModuleDb db, PaymentData data, PaymentBook book, ActivityCharges activities,
            BillableMembers groups, TreasuryAccess access) {
        return new ActivityPayments(db, data, book, activities, groups, access);
    }

    @Bean
    MemberFees memberFees(@Qualifier("treasuryDb") ModuleDb db, FeeBook book, OrderBook orders, TreasuryAccess access) {
        return new MemberFees(db, book, orders, access);
    }

    @Bean(destroyMethod = "close")
    OverdueTask overduePayments(@Qualifier("treasuryDb") ModuleDb db, PaymentBook book, ProofFiles files, TreasuryAccess access, GroupSource groups,
            Environment env) {
        OverdueTask t = new OverdueTask(db, book, files, access, groups);
        long ms = env.getProperty("mikraal.treasury.overdue.interval-ms", Long.class, 3_600_000L);
        if (ms > 0 && !env.getProperty("mikraal.seed.exit", Boolean.class, false)) {
            t.start(Duration.ofMillis(ms));
        }
        return t;
    }

    @Bean
    PaymentsPendingProvider paymentsPendingProvider(@Qualifier("treasuryDb") ModuleDb db, PaymentData data, TreasuryAccess access) {
        return new PaymentsPendingProvider(db, data, access);
    }

    @Bean
    ProofsReviewQueue proofsReviewQueue(@Qualifier("treasuryDb") ModuleDb db, TreasuryAccess access) {
        return new ProofsReviewQueue(db, access);
    }

    // --- Package 14 ---

    @Bean
    TreasuryExporter treasuryExporter(FamilyPaymentsJdbc payments, FamilyOrdersJdbc orders) {
        return new TreasuryExporter(payments, orders);
    }

    @Bean
    TreasuryEraser treasuryEraser(@Qualifier("treasuryDb") ModuleDb db) {
        return new TreasuryEraser(db);
    }

    @Bean
    UnpaidAfterWithdrawal unpaidAfterWithdrawal(@Qualifier("treasuryDb") ModuleDb db, PaymentData data) {
        return new UnpaidAfterWithdrawal(db, data);
    }

    /** The kraal web's menu (package 01). */
    @Bean
    Destination treasuryDestination() {
        return new Destination("payments", 70, TreasuryAccess.MANAGE);
    }
}
