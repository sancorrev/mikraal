package app.mikraal.platform.outbox;

import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Delivers in-process the events of every module's outbox.
 *
 * <ul>
 *   <li>Walks the groups one by one, with the group set in the context: RLS limits each pass to that group.</li>
 *   <li>Each event is locked with {@code FOR UPDATE SKIP LOCKED}, so several instances never deliver it at once.</li>
 *   <li>Each consumer processes it in a new transaction of its module and records it in {@code processed_events}
 *       in that same transaction: a repeated event is processed once.</li>
 *   <li>If a consumer fails, it is retried with increasing backoff; after {@code maxAttempts} the event is failed,
 *       recorded in {@code event_errors} and an alert is logged.</li>
 * </ul>
 */
public class Dispatcher implements AutoCloseable {

    private static final Logger LOG = LoggerFactory.getLogger(Dispatcher.class);
    private static final int BATCH_PER_GROUP = 100;

    private final List<Outbox> outboxes;
    private final List<EventConsumer> consumers;
    private final List<AccountEventConsumer> accountConsumers;
    private final GroupSource groups;
    private final EventErrors errors;
    private final JsonMapper json;
    private final Clock clock;
    private final int maxAttempts;
    private ScheduledExecutorService scheduler;

    public Dispatcher(List<Outbox> outboxes, List<EventConsumer> consumers, GroupSource groups,
                      EventErrors errors, JsonMapper json, Clock clock, int maxAttempts) {
        this(outboxes, consumers, List.of(), groups, errors, json, clock, maxAttempts);
    }

    public Dispatcher(List<Outbox> outboxes, List<EventConsumer> consumers,
                      List<AccountEventConsumer> accountConsumers, GroupSource groups,
                      EventErrors errors, JsonMapper json, Clock clock, int maxAttempts) {
        this.outboxes = List.copyOf(outboxes);
        this.consumers = List.copyOf(consumers);
        this.accountConsumers = List.copyOf(accountConsumers);
        this.groups = groups;
        this.errors = errors;
        this.json = json;
        this.clock = clock;
        this.maxAttempts = maxAttempts;
    }

    public synchronized void start(Duration interval) {
        if (scheduler != null) {
            return;
        }
        scheduler = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "event-dispatcher");
            t.setDaemon(true);
            return t;
        });
        scheduler.scheduleWithFixedDelay(this::dispatchWithoutFailing, interval.toMillis(), interval.toMillis(),
                TimeUnit.MILLISECONDS);
    }

    @Override
    public synchronized void close() {
        if (scheduler != null) {
            scheduler.shutdownNow();
            scheduler = null;
        }
    }

    private void dispatchWithoutFailing() {
        try {
            dispatch();
        } catch (RuntimeException e) {
            LOG.error("ALERT event dispatcher failure: {}", e.getClass().getSimpleName());
        }
    }

    /** A full pass over every group and outbox. Returns how many events were handled. */
    public int dispatch() {
        int processed = 0;
        for (UUID tenant : groups.groupIds()) {
            Context system = Context.system(tenant);
            for (Outbox outbox : outboxes) {
                processed += CurrentContext.with(system, () -> dispatchGroup(outbox));
            }
        }
        // Account events: without group, each in its own transaction.
        for (Outbox outbox : outboxes) {
            int n = 0;
            while (n < BATCH_PER_GROUP && Boolean.TRUE.equals(outbox.module().tx().withoutGroupNew(() -> handleOneFromAccount(outbox)))) {
                n++;
            }
            processed += n;
        }
        return processed;
    }

    private boolean handleOneFromAccount(Outbox outbox) {
        Optional<Pending> row = outbox.module().jdbc()
                .sql("""
                     select id, type, schema_version, envelope::text as envelope, attempts from account_outbox
                     where delivered_at is null and failed_at is null and next_attempt_at <= ?
                     order by id limit 1 for update skip locked""")
                .param(Timestamp.from(clock.instant()))
                .query((rs, n) -> new Pending(rs.getObject("id", UUID.class), rs.getString("type"),
                        rs.getInt("schema_version"), rs.getString("envelope"), rs.getInt("attempts")))
                .optional();
        if (row.isEmpty()) {
            return false;
        }
        Pending p = row.get();
        try {
            JsonNode over = json.readTree(p.over());
            AccountEventReceived event = new AccountEventReceived(p.id(), p.type(), p.version(),
                    UUID.fromString(over.path("accountid").asString()), Instant.parse(over.path("time").asString()),
                    over.path("data"));
            for (AccountEventConsumer c : accountConsumers) {
                if (c.types().contains(p.type())) {
                    // As the event's account: its tables without a group are protected by app.account_id.
                    Context account = new Context(event.accountId(), null, Context.SYSTEM);
                    CurrentContext.with(account, () -> c.module().tx().withoutGroupNew(() -> {
                        int created = c.module().jdbc().sql("""
                                insert into processed_account_events (consumer, event_id, account_id, processed_at)
                                values (?, ?, ?, ?) on conflict do nothing""")
                                .params(c.name(), event.id(), event.accountId(), Timestamp.from(clock.instant()))
                                .update();
                        if (created == 1) {
                            c.process(event);
                        }
                        return null;
                    }));
                }
            }
            outbox.module().jdbc().sql("update account_outbox set delivered_at = ?, attempts = attempts + 1 where id = ?")
                    .params(Timestamp.from(clock.instant()), p.id()).update();
        } catch (RuntimeException e) {
            int attempts = p.attempts() + 1;
            String reason = e.getClass().getSimpleName();
            if (attempts >= maxAttempts) {
                outbox.module().jdbc().sql("update account_outbox set attempts = ?, last_error = ?, failed_at = ? where id = ?")
                        .params(attempts, reason, Timestamp.from(clock.instant()), p.id()).update();
                errors.register(outbox.module().name(), p.type(), p.id(), null, reason);
            } else {
                Duration waiting = Duration.ofSeconds(Math.min(3600, 1L << Math.min(attempts, 12)));
                outbox.module().jdbc().sql("update account_outbox set attempts = ?, last_error = ?, next_attempt_at = ? where id = ?")
                        .params(attempts, reason, Timestamp.from(clock.instant().plus(waiting)), p.id()).update();
            }
        }
        return true;
    }

    private int dispatchGroup(Outbox outbox) {
        int processed = 0;
        while (processed < BATCH_PER_GROUP && Boolean.TRUE.equals(outbox.module().tx().inGroupNew(() -> handleOne(outbox)))) {
            processed++;
        }
        return processed;
    }

    private record Pending(UUID id, String type, int version, String over, int attempts) {
    }

    private boolean handleOne(Outbox outbox) {
        Instant now = clock.instant();
        Optional<Pending> row = outbox.module().jdbc()
                .sql("""
                     select id, type, schema_version, envelope::text as envelope, attempts from outbox
                     where delivered_at is null and failed_at is null and next_attempt_at <= ?
                     order by id limit 1 for update skip locked""")
                .param(Timestamp.from(now))
                .query((rs, n) -> new Pending(rs.getObject("id", UUID.class), rs.getString("type"),
                        rs.getInt("schema_version"), rs.getString("envelope"), rs.getInt("attempts")))
                .optional();
        if (row.isEmpty()) {
            return false;
        }
        Pending p = row.get();
        try {
            EventReceived event = read(p);
            for (EventConsumer c : consumers) {
                if (c.types().contains(p.type())) {
                    deliver(c, event);
                }
            }
            outbox.module().jdbc().sql("update outbox set delivered_at = ?, attempts = attempts + 1 where id = ?")
                    .params(Timestamp.from(clock.instant()), p.id()).update();
        } catch (RuntimeException e) {
            failure(outbox, p, e);
        }
        return true;
    }

    private EventReceived read(Pending p) {
        JsonNode over = json.readTree(p.over());
        String tenant = over.path("tenantid").asString(null);
        UUID currentTenant = CurrentContext.tenantRequired();
        if (tenant == null || !tenant.equals(currentTenant.toString())) {
            throw new EventWithoutGroup(p.type());
        }
        return new EventReceived(p.id(), p.type(), p.version(), currentTenant,
                Instant.parse(over.path("time").asString()), over.path("data"));
    }

    private void deliver(EventConsumer consumer, EventReceived event) {
        consumer.module().tx().inGroupNew(() -> {
            int created = consumer.module().jdbc()
                    .sql("""
                         insert into processed_events (tenant_id, consumer, event_id, processed_at)
                         values (?, ?, ?, ?) on conflict do nothing""")
                    .params(event.tenantId(), consumer.name(), event.id(), Timestamp.from(clock.instant()))
                    .update();
            if (created == 1) {
                consumer.process(event);
            }
        });
    }

    private void failure(Outbox outbox, Pending p, RuntimeException e) {
        int attempts = p.attempts() + 1;
        String reason = e.getClass().getSimpleName();
        UUID tenant = CurrentContext.tenantRequired();
        if (e instanceof EventWithoutGroup || attempts >= maxAttempts) {
            outbox.module().jdbc()
                    .sql("update outbox set attempts = ?, last_error = ?, failed_at = ? where id = ?")
                    .params(attempts, reason, Timestamp.from(clock.instant()), p.id()).update();
            errors.register(outbox.module().name(), p.type(), p.id(), tenant, reason);
        } else {
            Duration waiting = Duration.ofSeconds(Math.min(3600, 1L << Math.min(attempts, 12)));
            outbox.module().jdbc()
                    .sql("update outbox set attempts = ?, last_error = ?, next_attempt_at = ? where id = ?")
                    .params(attempts, reason, Timestamp.from(clock.instant().plus(waiting)), p.id()).update();
            LOG.warn("Event retry type={} event={} attempt={} reason={}", p.type(), p.id(), attempts, reason);
        }
    }
}
