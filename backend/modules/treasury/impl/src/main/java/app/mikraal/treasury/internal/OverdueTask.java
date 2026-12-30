package app.mikraal.treasury.internal;

import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.treasury.api.OverduePayments;
import java.time.Duration;
import java.time.LocalDate;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Package 13. Group by group: one that fails does not stop the others. */
class OverdueTask implements OverduePayments, AutoCloseable {

    private static final Logger LOG = LoggerFactory.getLogger(OverdueTask.class);

    private final ModuleDb db;
    private final PaymentBook book;
    private final ProofFiles files;
    private final TreasuryAccess access;
    private final GroupSource groups;
    private ScheduledExecutorService executor;

    OverdueTask(ModuleDb db, PaymentBook book, ProofFiles files, TreasuryAccess access, GroupSource groups) {
        this.db = db;
        this.book = book;
        this.files = files;
        this.access = access;
        this.groups = groups;
    }

    synchronized void start(Duration interval) {
        executor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "overdue-payments");
            t.setDaemon(true);
            return t;
        });
        executor.scheduleWithFixedDelay(() -> {
            try {
                tell();
            } catch (RuntimeException e) {
                LOG.error("ALERT could not go through the overdue payments: {}", e.getClass().getSimpleName());
            }
        }, interval.toMillis(), interval.toMillis(), TimeUnit.MILLISECONDS);
    }

    @Override
    public synchronized void close() {
        if (executor != null) {
            executor.shutdownNow();
            executor = null;
        }
    }

    @Override
    public int tell() {
        int n = 0;
        for (var tenant : groups.groupIds()) {
            try {
                n += CurrentContext.with(Context.system(tenant), () -> {
                    LocalDate today = access.today();
                    db.tx().inGroupNew(files::purge);
                    return db.tx().inGroupNew(() -> book.tellOverdue(today));
                });
            } catch (RuntimeException e) {
                LOG.error("ALERT could not look at the overdue payments of a group: group={} reason={}", tenant, e.getClass().getSimpleName());
            }
        }
        return n;
    }
}
