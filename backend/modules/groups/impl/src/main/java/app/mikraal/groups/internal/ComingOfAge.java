package app.mikraal.groups.internal;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.platform.outbox.Outbox;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Package 03. Publishes {@code groups.member-came-of-age.v1} only once per member with a current membership
 * who has turned 18 in their group's time. It cuts nothing: the guardians keep their rights.
 */
class ComingOfAge implements app.mikraal.groups.api.ComingOfAgeReview, AutoCloseable {

    private static final Logger LOG = LoggerFactory.getLogger(ComingOfAge.class);

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final GroupSource groups;
    private ScheduledExecutorService executor;

    ComingOfAge(ModuleDb db, Outbox outbox, Reads reads, GroupSource groups) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.groups = groups;
    }

    synchronized void start(Duration interval) {
        executor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "coming-of-age");
            t.setDaemon(true);
            return t;
        });
        executor.scheduleWithFixedDelay(() -> {
            try {
                review();
            } catch (RuntimeException e) {
                LOG.error("ALERT could not review coming of age: {}", e.getClass().getSimpleName());
            }
        }, interval.toMillis(), interval.toMillis(), TimeUnit.MILLISECONDS);
    }

    /** Returns how many events it published. Idempotent. */
    @Override
    public int review() {
        int n = 0;
        for (UUID tenant : groups.groupIds()) {
            n += CurrentContext.with(Context.system(tenant), () -> db.tx().inGroupNew(this::reviewGroup));
        }
        return n;
    }

    private int reviewGroup() {
        LocalDate today = reads.today();
        Timestamp now = reads.now();
        List<UUID> updated = db.jdbc().sql("""
                select distinct p.id from person p join membership pe on pe.person_id = p.id
                where pe.role = 'member' and pe.valid_from <= ? and (pe.valid_to is null or pe.valid_to > ?)
                  and p.deleted_at is null and p.birth_date <= ?
                  and not exists (select 1 from coming_of_age m where m.person_id = p.id)""")
                .params(now, now, today.minusYears(18)).query(UUID.class).list();
        for (UUID person : updated) {
            db.jdbc().sql("""
                    insert into coming_of_age (tenant_id, person_id, reached_at)
                    values (nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?)""")
                    .params(person, now).update();
            outbox.publish(Event.of("groups.member-came-of-age.v1", Map.of("personId", person)));
        }
        return updated.size();
    }

    @Override
    public synchronized void close() {
        if (executor != null) {
            executor.shutdownNow();
        }
    }
}
