package app.mikraal.groups.internal;

import app.mikraal.groups.api.FamilyReminders;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.platform.outbox.Outbox;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.function.IntSupplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Package 11. Walks the groups, each with its own day. It only publishes events: the activities module decides whom,
 * how and at what time. Repeating it the same day tells nothing twice.
 */
final class FamilyRemindersTask implements FamilyReminders, AutoCloseable {

    private static final Logger LOG = LoggerFactory.getLogger(FamilyRemindersTask.class);
    /** Days before a deadline on which whoever has not finished is reminded without anyone asking. */
    static final Set<Long> DAYS_BEFORE = Set.of(7L, 1L);

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final DocumentData documents;
    private final RenewalsJdbc renewals;
    private final UpdatePeriodsJdbc periods;
    private final GroupSource groups;
    private ScheduledExecutorService executor;

    FamilyRemindersTask(ModuleDb db, Outbox outbox, Reads reads, DocumentData documents, RenewalsJdbc renewals,
                        UpdatePeriodsJdbc periods, GroupSource groups) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.documents = documents;
        this.renewals = renewals;
        this.periods = periods;
        this.groups = groups;
    }

    synchronized void start(Duration interval) {
        executor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "family-reminders");
            t.setDaemon(true);
            return t;
        });
        executor.scheduleWithFixedDelay(this::review, interval.toMillis(), interval.toMillis(), TimeUnit.MILLISECONDS);
    }

    @Override
    public synchronized void close() {
        if (executor != null) {
            executor.shutdownNow();
            executor = null;
        }
    }

    /** Whether today is one of the days to remind, and not the very day the families were told it opened. */
    static boolean remindToday(LocalDate today, LocalDate opened, LocalDate deadline) {
        return opened.isBefore(today) && DAYS_BEFORE.contains(java.time.temporal.ChronoUnit.DAYS.between(today, deadline));
    }

    /** How many documents and accounts it published something about. One group or one area failing does not stop the rest. */
    @Override
    public int review() {
        int n = 0;
        for (UUID tenant : groups.groupIds()) {
            n += CurrentContext.with(Context.system(tenant), () -> safely(tenant, this::expiringDocuments)
                    + safely(tenant, periods::remindDue) + safely(tenant, renewals::remindDue));
        }
        return n;
    }

    private int safely(UUID tenant, IntSupplier area) {
        try {
            return db.tx().inGroupNew(area::getAsInt);
        } catch (RuntimeException e) {
            LOG.error("ALERT could not review the reminders of a group: group={} reason={}", tenant, e.getClass().getSimpleName());
            return 0;
        }
    }

    private record Expiring(UUID version, UUID member, UUID type) {
    }

    /** One in review is left unmarked: if it is rejected, the family is told on the next pass. */
    private int expiringDocuments() {
        LocalDate today = reads.today();
        List<Expiring> candidates = db.jdbc().sql("""
                select id, member_id, document_type_id from document_version
                where valid_to is null and expiry_told_at is null and expires_on >= ? and expires_on <= ?
                order by expires_on, id for update skip locked""")
                .params(today, today.plusDays(DocumentStates.EXPIRING_SOON_DAYS))
                .query((rs, n) -> new Expiring(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class)))
                .list();
        if (candidates.isEmpty()) {
            return 0;
        }
        Map<UUID, List<DocumentData.Item>> items = documents.items(documents.memberships(
                candidates.stream().map(Expiring::member).distinct().toList()));
        int n = 0;
        for (Expiring c : candidates) {
            boolean tell = items.getOrDefault(c.member(), List.of()).stream().anyMatch(i -> i.type().id().equals(c.type())
                    && NotificationAudiencesJdbc.expiring(i) && NotificationAudiencesJdbc.toDo(i));
            if (tell) {
                db.jdbc().sql("update document_version set expiry_told_at = ? where id = ?").params(reads.now(), c.version()).update();
                outbox.publish(Event.of("groups.document-expiring.v1", Map.of("documentVersionId", c.version().toString(),
                        "memberId", c.member().toString(), "documentTypeId", c.type().toString())));
                n++;
            }
        }
        return n;
    }
}
