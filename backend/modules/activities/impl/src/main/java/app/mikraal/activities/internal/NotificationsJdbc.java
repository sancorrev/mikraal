package app.mikraal.activities.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.activities.api.NotificationQueue;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.language.Language;
import app.mikraal.platform.language.TextCatalog;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.platform.push.PushChannel;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Package 11. The notifications port: something to tell some accounts goes into the queue in the same transaction as
 * its cause, and a task sends it by each channel, group by group.
 *
 * <ul>
 *   <li>Once per account and cause ({@code dedup_key}), and each channel with its own state: a retry sends only what is
 *   missing. The row is locked while it is sent, so two instances never send the same one. If the process dies between
 *   the provider's answer and the commit it can go out twice; the push carries the same id, so the phone shows one.</li>
 *   <li>A channel that fails rests for the remainder of that group's pass, so one that is down does not stop the other.</li>
 *   <li>What leaves is generic ({@link Template}). The log has the channel, the ids and the class of the error.</li>
 * </ul>
 */
class NotificationsJdbc implements NotificationQueue, AutoCloseable {

    private static final Logger LOG = LoggerFactory.getLogger(NotificationsJdbc.class);
    static final int MAX_ATTEMPTS = 8;
    private static final int BATCH_PER_GROUP = 200;
    private static final String PUSH = "push";
    private static final String EMAIL = "email";

    /** What to tell, the same to every account; {@code members}: account -> the members it is told about. */
    record Request(Template template, String dedupKey, UUID referenceId, UUID sectionId, Map<UUID, Set<UUID>> members) {
    }

    private record Delivery(UUID notification, UUID account, String kind, UUID reference, UUID section, List<UUID> members,
                            String channel, int attempts, Set<UUID> doneDevices) {
    }

    /** @param failure null if there is nothing left to try */
    private record Outcome(String status, String code, RuntimeException failure) {
        static Outcome skipped(String code) {
            return new Outcome("skipped", code, null);
        }

        static final Outcome SENT = new Outcome("sent", null, null);
    }

    private final ModuleDb db;
    private final DevicesJdbc devices;
    private final Accounts accounts;
    private final Permissions permissions;
    private final Groups groups;
    private final NoticeAudiences audiences;
    private final GroupSource source;
    private final PushChannel push;
    private final EmailChannel email;
    private final TextCatalog texts;
    private final Clock clock;
    private ScheduledExecutorService executor;

    NotificationsJdbc(ModuleDb db, DevicesJdbc devices, Accounts accounts, Permissions permissions, Groups groups,
                      NoticeAudiences audiences, GroupSource source, PushChannel push, EmailChannel email, TextCatalog texts,
                      Clock clock) {
        this.db = db;
        this.devices = devices;
        this.accounts = accounts;
        this.permissions = permissions;
        this.groups = groups;
        this.audiences = audiences;
        this.source = source;
        this.push = push;
        this.email = email;
        this.texts = texts;
        this.clock = clock;
    }

    // --- In ---------------------------------------------------------------------------------------------------

    /** Inside the module's transaction, in the context's group. An account already told with that key is left out. */
    void enqueue(Request r) {
        UUID tenant = CurrentContext.tenantRequired();
        Timestamp now = Timestamp.from(clock.instant());
        new JdbcTemplate(db.dataSource()).batchUpdate("""
                insert into notification (id, tenant_id, account_id, kind, dedup_key, reference_id, section_id, member_ids, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (tenant_id, account_id, dedup_key) do nothing""",
                r.members().entrySet().stream().map(e -> new Object[] {Ids.newId(), tenant, e.getKey(), r.template().kind(),
                        r.dedupKey(), r.referenceId(), r.sectionId(), e.getValue().toArray(UUID[]::new), now}).toList());
        db.jdbc().sql("""
                insert into notification_delivery (tenant_id, notification_id, channel, next_attempt_at)
                select n.tenant_id, n.id, c.channel, ? from notification n cross join (values ('push'), ('email')) c(channel)
                where n.dedup_key = ? and n.account_id = any(?) on conflict do nothing""")
                .params(now, r.dedupKey(), r.members().keySet().toArray(UUID[]::new)).update();
    }

    // --- Out --------------------------------------------------------------------------------------------------

    synchronized void start(Duration interval) {
        executor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "notifications");
            t.setDaemon(true);
            return t;
        });
        executor.scheduleWithFixedDelay(() -> {
            try {
                deliver();
            } catch (RuntimeException e) {
                LOG.error("ALERT could not go through the notifications: {}", e.getClass().getSimpleName());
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
    public int deliver() {
        int n = 0;
        for (UUID tenant : source.groupIds()) {
            try {
                n += CurrentContext.with(Context.system(tenant), this::deliverGroup);
            } catch (RuntimeException e) {
                LOG.error("ALERT could not send the notifications of a group: group={} reason={}", tenant, e.getClass().getSimpleName());
            }
        }
        return n;
    }

    private int deliverGroup() {
        Set<String> resting = new HashSet<>();
        int n = 0;
        while (n < BATCH_PER_GROUP && Boolean.TRUE.equals(db.tx().inGroupNew(() -> next(resting)))) {
            n++;
        }
        return n;
    }

    private boolean next(Set<String> resting) {
        Optional<Delivery> due = db.jdbc().sql("""
                select n.id, n.account_id, n.kind, n.reference_id, n.section_id, n.member_ids, d.channel, d.attempts, d.done_devices
                from notification_delivery d join notification n on n.id = d.notification_id
                where d.status = 'pending' and d.next_attempt_at <= ? and d.channel <> all(?)
                order by d.next_attempt_at, d.notification_id limit 1 for update of d skip locked""")
                .params(Timestamp.from(clock.instant()), resting.toArray(String[]::new))
                .query((rs, n) -> new Delivery(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3),
                        rs.getObject(4, UUID.class), rs.getObject(5, UUID.class), List.of((UUID[]) rs.getArray(6).getArray()),
                        rs.getString(7), rs.getInt(8), new HashSet<>(List.of((UUID[]) rs.getArray(9).getArray()))))
                .optional();
        if (due.isEmpty()) {
            return false;
        }
        Delivery d = due.get();
        Outcome o;
        try {
            o = send(d);
        } catch (RuntimeException e) {
            o = new Outcome("pending", null, e);
        }
        if (o.failure() != null) {
            resting.add(d.channel());
            o = again(d, o.failure());
        }
        Instant now = clock.instant();
        boolean pending = "pending".equals(o.status());
        int attempts = d.attempts() + 1;
        db.jdbc().sql("""
                update notification_delivery set status = ?, outcome = ?, attempts = ?, done_devices = ?, next_attempt_at = ?,
                  finished_at = ? where notification_id = ? and channel = ?""")
                .params(o.status(), o.code(), attempts, d.doneDevices().toArray(UUID[]::new),
                        Timestamp.from(pending ? now.plus(backoff(attempts)) : now), pending ? null : Timestamp.from(now),
                        d.notification(), d.channel())
                .update();
        return true;
    }

    /** 10 s, 40 s, 3 min, 11 min, 43 min and then every hour: some three hours in all. */
    static Duration backoff(int attempts) {
        return Duration.ofSeconds(Math.min(3600, 10L << (2 * Math.min(attempts - 1, 6))));
    }

    private static Outcome again(Delivery d, RuntimeException e) {
        String reason = e.getClass().getSimpleName();
        if (d.attempts() + 1 < MAX_ATTEMPTS) {
            LOG.warn("Notification retry channel={} notification={} attempt={} reason={}", d.channel(), d.notification(),
                    d.attempts() + 1, reason);
            return new Outcome("pending", reason, null);
        }
        LOG.error("ALERT could not send a notification: channel={} notification={} reason={}", d.channel(), d.notification(), reason);
        // Some phone of the person did get it.
        return d.doneDevices().isEmpty() ? new Outcome("failed", reason, null) : Outcome.SENT;
    }

    private Outcome send(Delivery d) {
        // It may have waited for hours: whoever lost the right in between is not told anything.
        if (d.members().stream().noneMatch(m -> permissions.can(d.account(), Relations.RECEIVES_NOTICES, FgaObject.member(m)))) {
            return Outcome.skipped("no-longer-receives");
        }
        Template template = Template.of(d.kind());
        Language language = accounts.languageOf(d.account()).flatMap(Language::fromLabel).orElse(Language.ES_ES);
        return switch (d.channel()) {
            case PUSH -> push(d, template, language);
            case EMAIL -> {
                String address = accounts.emailsOf(List.of(d.account())).get(d.account());
                if (address == null) {
                    yield Outcome.skipped("no-address");
                }
                Template.Text t = template.email(texts, language, values(d));
                email.send(new EmailChannel.Email(address, t.title(), t.body()));
                yield Outcome.SENT;
            }
            default -> throw new IllegalStateException("Unknown channel");
        };
    }

    private Outcome push(Delivery d, Template template, Language language) {
        List<DevicesJdbc.Device> to = new ArrayList<>(devices.of(d.account()));
        to.removeIf(x -> d.doneDevices().contains(x.id()));
        RuntimeException failure = null;
        Template.Text t = to.isEmpty() ? null : template.push(texts, language, values(d));
        for (DevicesJdbc.Device device : to) {
            try {
                PushChannel.Result r = push.send(new PushChannel.Push(d.notification(), device.platform(), device.token(), t.title(),
                        t.body(), Map.of("kind", d.kind(), "screen", template.screen(), "referenceId", d.reference().toString(),
                                "groupId", CurrentContext.tenantRequired().toString())));
                if (r == PushChannel.Result.UNREGISTERED) {
                    devices.forget(d.account(), device);
                } else {
                    d.doneDevices().add(device.id());
                }
            } catch (RuntimeException e) {
                failure = e;
            }
        }
        if (failure != null) {
            return new Outcome("pending", null, failure);
        }
        return d.doneDevices().isEmpty() ? Outcome.skipped("no-device") : Outcome.SENT;
    }

    private Map<Template.Field, String> values(Delivery d) {
        Map<Template.Field, String> r = new EnumMap<>(Template.Field.class);
        r.put(Template.Field.GROUP, groups.name(CurrentContext.tenantRequired()).orElse(""));
        Families.Section section = d.section() == null ? null : audiences.sections(List.of(d.section())).get(d.section());
        r.put(Template.Field.SECTION, section == null ? "" : section.name());
        return r;
    }
}
