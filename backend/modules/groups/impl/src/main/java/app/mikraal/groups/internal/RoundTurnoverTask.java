package app.mikraal.groups.internal;

import app.mikraal.groups.api.RoundTurnover;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.GroupSource;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Package 10, third part. Walks the groups, each in its own transaction and time zone: first the withdrawals whose
 * last day has passed and then the turnover to the new round. The group's failure is logged without its data and
 * retried on the next pass.
 */
final class RoundTurnoverTask implements RoundTurnover, AutoCloseable {

    private static final Logger LOG = LoggerFactory.getLogger(RoundTurnoverTask.class);

    private final ModuleDb db;
    private final RoundsJdbc rounds;
    private final WithdrawalsJdbc withdrawals;
    private final GroupSource groups;
    private ScheduledExecutorService executor;

    RoundTurnoverTask(ModuleDb db, RoundsJdbc rounds, WithdrawalsJdbc withdrawals, GroupSource groups) {
        this.db = db;
        this.rounds = rounds;
        this.withdrawals = withdrawals;
        this.groups = groups;
    }

    synchronized void start(Duration interval) {
        executor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "round-turnover");
            t.setDaemon(true);
            return t;
        });
        executor.scheduleWithFixedDelay(() -> {
            try {
                review();
            } catch (RuntimeException e) {
                LOG.error("ALERT could not review the turnover of rounds: {}", e.getClass().getSimpleName());
            }
        }, interval.toMillis(), interval.toMillis(), TimeUnit.MILLISECONDS);
    }

    @Override
    public Result review() {
        int[] done = new int[2];
        for (UUID tenant : groups.groupIds()) {
            try {
                CurrentContext.with(Context.system(tenant), () -> {
                    done[1] += db.tx().inGroupNew(withdrawals::applyDue);
                    done[0] += db.tx().inGroupNew(rounds::turnOver) ? 1 : 0;
                });
            } catch (RuntimeException e) {
                LOG.error("ALERT could not turn over the round of a group: group={} reason={}", tenant, e.getClass().getSimpleName());
            }
        }
        return new Result(done[0], done[1]);
    }

    @Override
    public synchronized void close() {
        if (executor != null) {
            executor.shutdownNow();
        }
    }
}
