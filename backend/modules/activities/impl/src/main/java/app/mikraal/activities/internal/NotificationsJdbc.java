package app.mikraal.activities.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.activities.api.NotificationQueue;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.groups.api.NotificationAudiences;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.language.Language;
import app.mikraal.platform.language.TextCatalog;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.platform.push.PushChannel;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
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
 *   <li>What is automatic waits a few minutes, so that several of a topic leave as one, and never leaves in the quiet
 *   hours of the group. Whether the account may still be told, whether there is still something to tell and by which
 *   channels it wants it are looked at when it leaves, not when it was queued.</li>
 *   <li>What leaves is generic ({@link Template}). The log has the channel, the ids and the class of the error.</li>
 * </ul>
 */
class NotificationsJdbc implements NotificationQueue, AutoCloseable {

    private static final Logger LOG = LoggerFactory.getLogger(NotificationsJdbc.class);
    static final int MAX_ATTEMPTS = 8;
    private static final int BATCH_PER_GROUP = 200;
    private static final String PUSH = Template.PUSH;
    private static final String EMAIL = Template.EMAIL;
    private static final String PENDING = "pending";
    /** How long what already finished is kept, and a phone whose app is never opened. */
    static final Duration KEEP_FINISHED = Duration.ofDays(90);
    static final Duration KEEP_DEVICES = Duration.ofDays(270);
    private static final int PURGE_BATCH = 5000;
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    /** What to tell, the same to every account; {@code members}: account -> the members it is told about. */
    record Request(Template template, String dedupKey, UUID referenceId, UUID sectionId, Map<UUID, Set<UUID>> members) {
    }

    private record Delivery(UUID notification, UUID account, Template template, UUID reference, UUID section,
                            List<UUID> members, String channel, int attempts, Set<UUID> doneDevices, UUID batch) {
    }

    /** What can be told now of a delivery: its deadline of today, and the address if it is not the account's. */
    private record Live(Delivery delivery, LocalDate deadline, String address) {
    }

    /** @param failure null if there is nothing left to try */
    private record Outcome(String status, String code, RuntimeException failure) {
        static Outcome skipped(String code) {
            return new Outcome("skipped", code, null);
        }

        static final Outcome SENT = new Outcome("sent", null, null);
    }

    /** What a delivery comes to when looked at: something to tell, or the code of why not. */
    private record Looked(Live live, String skip) {
        static Looked skip(String code) {
            return new Looked(null, code);
        }
    }

    /** What stays out for the rest of a pass: a channel that failed, and an account another instance is telling. */
    private record Pass(Set<String> resting, Set<String> busy) {
    }

    /** @param quiet empty if there are none */
    record Settings(Duration grouping, Optional<QuietHours> quiet) {
    }

    private final ModuleDb db;
    private final DevicesJdbc devices;
    private final Accounts accounts;
    private final Permissions permissions;
    private final Groups groups;
    private final NoticeAudiences audiences;
    private final NotificationAudiences recipients;
    private final NotificationPreferencesJdbc preferences;
    private final ActivityRelevance activities;
    private final GroupSource source;
    private final PushChannel push;
    private final EmailChannel email;
    private final GroupMailbox mailbox;
    private final TextCatalog texts;
    private final Clock clock;
    private final Settings settings;
    private ScheduledExecutorService executor;

    NotificationsJdbc(ModuleDb db, DevicesJdbc devices, Accounts accounts, Permissions permissions, Groups groups,
                      NoticeAudiences audiences, NotificationAudiences recipients, NotificationPreferencesJdbc preferences,
                      ActivityRelevance activities, GroupSource source, PushChannel push, EmailChannel email, GroupMailbox mailbox,
                      TextCatalog texts, Clock clock, Settings settings) {
        this.db = db;
        this.devices = devices;
        this.accounts = accounts;
        this.permissions = permissions;
        this.groups = groups;
        this.audiences = audiences;
        this.recipients = recipients;
        this.preferences = preferences;
        this.activities = activities;
        this.source = source;
        this.push = push;
        this.email = email;
        this.mailbox = mailbox;
        this.texts = texts;
        this.clock = clock;
        this.settings = settings;
    }

    // --- In ---------------------------------------------------------------------------------------------------

    /**
     * Inside the module's transaction, in the context's group. An account already told with that key is left out: returns how
     * many are not. By order of account: two at once wait for each other instead of deadlocking.
     */
    int enqueue(Request r) {
        if (r.members().isEmpty()) {
            return 0;
        }
        UUID tenant = CurrentContext.tenantRequired();
        Instant at = clock.instant();
        Timestamp now = Timestamp.from(at);
        Timestamp first = Timestamp.from(r.template().automatic() ? at.plus(settings.grouping()) : at);
        int[] fresh = new JdbcTemplate(db.dataSource()).batchUpdate("""
                insert into notification (id, tenant_id, account_id, kind, dedup_key, reference_id, section_id, member_ids, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (tenant_id, account_id, dedup_key) do nothing""",
                r.members().entrySet().stream().sorted(Map.Entry.comparingByKey()).map(e -> new Object[] {Ids.newId(), tenant, e.getKey(), r.template().kind(),
                        r.dedupKey(), r.referenceId(), r.sectionId(), e.getValue().toArray(UUID[]::new), now}).toList());
        db.jdbc().sql("""
                insert into notification_delivery (tenant_id, notification_id, channel, next_attempt_at)
                select n.tenant_id, n.id, c.channel, ? from notification n cross join unnest(?::text[]) c(channel)
                where n.dedup_key = ? and n.account_id = any(?) on conflict do nothing""")
                .params(first, r.template().channels().toArray(String[]::new), r.dedupKey(), r.members().keySet().toArray(UUID[]::new)).update();
        return Arrays.stream(fresh).sum();
    }

    /** What was about to be told of something is no longer true: it does not leave. */
    void withdraw(Set<Template> templates, UUID reference) {
        db.jdbc().sql("""
                update notification_delivery d set status = 'skipped', outcome = ?, finished_at = ?
                from notification n where n.id = d.notification_id and d.status = 'pending' and n.reference_id = ? and n.kind = any(?)""")
                .params(NO_LONGER_NEEDED, Timestamp.from(clock.instant()), reference,
                        templates.stream().map(Template::kind).toArray(String[]::new)).update();
    }

    // --- Out --------------------------------------------------------------------------------------------------

    synchronized void start(Duration interval, Duration purgeInterval) {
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
        if (purgeInterval.isPositive()) {
            executor.scheduleWithFixedDelay(() -> {
                try {
                    purge();
                } catch (RuntimeException e) {
                    LOG.error("ALERT could not purge the notifications: {}", e.getClass().getSimpleName());
                }
            }, purgeInterval.toMillis(), purgeInterval.toMillis(), TimeUnit.MILLISECONDS);
        }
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
        ZoneId zone = groups.timeZone(CurrentContext.tenantRequired()).orElseThrow();
        Pass pass = new Pass(new HashSet<>(), new HashSet<>());
        int n = 0;
        while (n < BATCH_PER_GROUP && Boolean.TRUE.equals(db.tx().inGroupNew(() -> next(zone, pass)))) {
            n++;
        }
        return n;
    }

    private static final String DELIVERIES = """
            select n.id, n.account_id, n.kind, n.reference_id, n.section_id, n.member_ids, d.channel, d.attempts, d.done_devices, d.batch_id
            from notification_delivery d join notification n on n.id = d.notification_id
            where d.status = 'pending'\s""";

    private static Delivery delivery(ResultSet rs, int n) throws SQLException {
        return new Delivery(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), Template.of(rs.getString(3)),
                rs.getObject(4, UUID.class), rs.getObject(5, UUID.class), List.of((UUID[]) rs.getArray(6).getArray()),
                rs.getString(7), rs.getInt(8), new HashSet<>(List.of((UUID[]) rs.getArray(9).getArray())),
                rs.getObject(10, UUID.class));
    }

    private static String person(Delivery d) {
        return d.account() + "/" + d.channel();
    }

    /** The next one due, with those that go with it. False if there is none left in this pass. */
    private boolean next(ZoneId zone, Pass pass) {
        Instant now = clock.instant();
        // Push before email: the push service may say that a phone is gone, and then the email is what is left.
        Optional<Delivery> due = db.jdbc().sql(DELIVERIES + """
                and d.next_attempt_at <= ? and d.channel <> all(?) and n.account_id::text || '/' || d.channel <> all(?)
                order by d.next_attempt_at, d.channel desc, d.notification_id limit 1 for update of d skip locked""")
                .params(Timestamp.from(now), pass.resting().toArray(String[]::new), pass.busy().toArray(String[]::new))
                .query(NotificationsJdbc::delivery).optional();
        if (due.isEmpty()) {
            return false;
        }
        Delivery first = due.get();
        List<Delivery> batch = List.of(first);
        if (first.template().automatic()) {
            // Another instance gathering the same account's would split in two what goes together.
            if (!db.jdbc().sql("select pg_try_advisory_xact_lock(hashtextextended(?, 0))")
                    .param("notifications/" + person(first)).query(Boolean.class).single()) {
                pass.busy().add(person(first));
                return true;
            }
            Optional<Instant> later = settings.quiet().flatMap(q -> q.until(now, zone));
            batch = with(first);
            if (later.isPresent() && batch.stream().noneMatch(d -> activities.cannotWait(d.template(), d.reference(), d.members(), later.get()))) {
                postpone(batch, later.get());
                return true;
            }
        }
        UUID id = first.batch() == null ? first.notification() : first.batch();
        List<Live> live = new ArrayList<>();
        Map<UUID, Outcome> outcomes = new LinkedHashMap<>();
        Outcome sent = null;
        try {
            for (Delivery d : batch) {
                Looked l = look(d);
                if (l.live() == null) {
                    outcomes.put(d.notification(), Outcome.skipped(l.skip()));
                } else {
                    live.add(l.live());
                }
            }
            if (!live.isEmpty()) {
                sent = send(id, live);
            }
        } catch (RuntimeException e) {
            sent = new Outcome(PENDING, null, e);
            outcomes.clear();
        }
        // The phones that already have it are the whole batch's: it was one push.
        Set<UUID> done = new HashSet<>();
        batch.forEach(d -> done.addAll(d.doneDevices()));
        if (sent != null && sent.failure() != null) {
            pass.resting().add(first.channel());
            sent = again(first, done, sent.failure());
        }
        for (Delivery d : batch) {
            finish(d, id, outcomes.getOrDefault(d.notification(), sent), done);
        }
        return true;
    }

    /** Those of the same account, channel and topic not tried yet; or, in a retry, exactly those of the first time. */
    private List<Delivery> with(Delivery first) {
        if (first.batch() != null) {
            return db.jdbc().sql(DELIVERIES + """
                    and n.account_id = ? and d.channel = ? and d.batch_id = ? order by n.created_at, n.id for update of d""")
                    .params(first.account(), first.channel(), first.batch()).query(NotificationsJdbc::delivery).list();
        }
        // Without what a person sends when they choose to: it shares the topic with the board, but it does not wait.
        String[] kinds = Arrays.stream(Template.values()).filter(t -> t.automatic() && t.topic() == first.template().topic())
                .map(Template::kind).toArray(String[]::new);
        return db.jdbc().sql(DELIVERIES + """
                and n.account_id = ? and d.channel = ? and n.kind = any(?) and d.attempts = 0 and d.batch_id is null
                order by n.created_at, n.id for update of d""")
                .params(first.account(), first.channel(), kinds).query(NotificationsJdbc::delivery).list();
    }

    /** Not an attempt: nothing was tried. */
    private void postpone(List<Delivery> batch, Instant to) {
        db.jdbc().sql("update notification_delivery set next_attempt_at = ? where notification_id = any(?) and channel = ?")
                .params(Timestamp.from(to), batch.stream().map(Delivery::notification).toArray(UUID[]::new), batch.get(0).channel())
                .update();
    }

    private void finish(Delivery d, UUID batch, Outcome o, Set<UUID> doneDevices) {
        Instant now = clock.instant();
        boolean pending = PENDING.equals(o.status());
        int attempts = d.attempts() + 1;
        db.jdbc().sql("""
                update notification_delivery set status = ?, outcome = ?, attempts = ?, done_devices = ?, next_attempt_at = ?,
                  finished_at = ?, batch_id = ? where notification_id = ? and channel = ?""")
                .params(o.status(), o.code(), attempts, doneDevices.toArray(UUID[]::new),
                        Timestamp.from(pending ? now.plus(backoff(attempts)) : now), pending ? null : Timestamp.from(now),
                        batch, d.notification(), d.channel())
                .update();
        emailInstead(d, o.status(), o.code());
    }

    /** 10 s, 40 s, 3 min, 11 min, 43 min and then every hour: some three hours in all. */
    static Duration backoff(int attempts) {
        return Duration.ofSeconds(Math.min(3600, 10L << (2 * Math.min(attempts - 1, 6))));
    }

    private static Outcome again(Delivery d, Set<UUID> doneDevices, RuntimeException e) {
        String reason = e.getClass().getSimpleName();
        if (d.attempts() + 1 < MAX_ATTEMPTS) {
            LOG.warn("Notification retry channel={} notification={} attempt={} reason={}", d.channel(), d.notification(),
                    d.attempts() + 1, reason);
            return new Outcome(PENDING, reason, null);
        }
        LOG.error("ALERT could not send a notification: channel={} notification={} reason={}", d.channel(), d.notification(), reason);
        // Some phone of the person did get it.
        return doneDevices.isEmpty() ? new Outcome("failed", reason, null) : Outcome.SENT;
    }

    // --- What is still true when it leaves -------------------------------------------------------------------

    /** It may have waited for hours: whoever lost the right, or already did it, is not told anything. */
    private Looked look(Delivery d) {
        return switch (d.template().audience()) {
            case FAMILY -> family(d);
            case APPLICANT -> recipients.applicant(d.reference()).filter(a -> a.accountId().equals(d.account()))
                    .map(a -> new Looked(new Live(d, null, a.email()), null)).orElse(Looked.skip("no-longer-applies"));
            case ACCOUNT -> (d.template() == Template.DATA_EXPORT_READY ? recipients.dataExport(d.reference())
                    : recipients.rightsRequestFamily(d.reference())).contains(d.account()) ? as(d) : Looked.skip("no-longer-applies");
            case COORDINATION -> switch (d.template()) {
                case RIGHTS_REQUEST_SUBMITTED, RIGHTS_REQUEST_DUE -> {
                    if (!permissions.can(d.account(), Relations.MANAGE_FAMILIES, FgaObject.group(CurrentContext.tenantRequired()))) {
                        yield Looked.skip("no-longer-coordinates");
                    }
                    yield recipients.awaitsRightsAnswer(d.reference()) ? as(d) : Looked.skip(NO_LONGER_NEEDED);
                }
                case EMAIL_ACCOUNT_DISCONNECTED -> mailbox(d);
                case PAYMENT_PLAN_TO_CONFIRM, REFUND_TO_SETTLE -> permissions.can(d.account(), Relations.MANAGE_PAYMENTS,
                        FgaObject.group(CurrentContext.tenantRequired())) ? as(d) : Looked.skip("no-longer-coordinates");
                case GROUP_ACCOUNT_CHANGED -> recipients.groupCoordination().contains(d.account()) ? as(d) : Looked.skip("no-longer-coordinates");
                default -> coordination(d);
            };
        };
    }

    private static Looked as(Delivery d) {
        return new Looked(new Live(d, null, null), null);
    }

    private Looked family(Delivery d) {
        List<UUID> members = d.members().stream()
                .filter(m -> permissions.can(d.account(), Relations.RECEIVES_NOTICES, FgaObject.member(m))).toList();
        if (members.isEmpty()) {
            return Looked.skip("no-longer-receives");
        }
        return switch (d.template()) {
            case RENEWAL_OPENED, RENEWAL_REMINDER -> toDo(d, recipients.renewal(d.reference(), members));
            case UPDATE_PERIOD_OPENED, UPDATE_REMINDER -> toDo(d, recipients.updatePeriod(d.reference(), members));
            case DOCUMENT_REQUESTED, TEXT_TO_SIGN, DOCUMENT_EXPIRING -> recipients.documentToDo(d.reference(), members).isEmpty()
                    ? Looked.skip(NO_LONGER_NEEDED) : new Looked(new Live(d, null, null), null);
            case ANNOUNCEMENT, ANNOUNCEMENT_REMINDER -> announcement(d, members);
            case ACTIVITY_PUBLISHED, ACTIVITY_CHANGED, ACTIVITY_CANCELLED, ACTIVITY_PLACE_OFFERED, ACTIVITY_TO_SIGN, ACTIVITY_REMINDER ->
                    activities.holds(d.template(), d.reference(), members) ? new Looked(new Live(d, null, null), null)
                            : Looked.skip(NO_LONGER_NEEDED);
            // Not even that there is a payment is said to whoever cannot pay for that member.
            case PAYMENT_REQUESTED, PAYMENT_REJECTED, PAYMENT_VERIFIED, PAYMENT_OVERDUE -> members.stream()
                    .anyMatch(m -> permissions.can(d.account(), Relations.CAN_PAY, FgaObject.member(m))) ? as(d) : Looked.skip("no-longer-receives");
            default -> new Looked(new Live(d, null, null), null);
        };
    }

    /** Still published, for a day that has not passed and for a section where one of its members is today. */
    private Looked announcement(Delivery d, List<UUID> members) {
        LocalDate today = LocalDate.ofInstant(clock.instant(), groups.timeZone(CurrentContext.tenantRequired()).orElseThrow());
        Optional<Set<UUID>> sections = db.jdbc().sql("""
                select section_ids from announcement where id = ? and status = 'published' and date >= ? and deleted_at is null""")
                .params(d.reference(), today)
                .query((rs, n) -> Set.of((UUID[]) rs.getArray(1).getArray())).optional();
        if (sections.isEmpty()) {
            return Looked.skip(NO_LONGER_NEEDED);
        }
        boolean there = audiences.sectionsOf(members).values().stream().anyMatch(s -> sections.get().isEmpty() || sections.get().contains(s));
        return there ? new Looked(new Live(d, null, null), null) : Looked.skip("no-longer-receives");
    }

    private Looked mailbox(Delivery d) {
        if (!permissions.can(d.account(), Relations.MANAGE_EMAIL_ACCOUNT, FgaObject.group(CurrentContext.tenantRequired()))) {
            return Looked.skip("no-longer-coordinates");
        }
        return mailbox.stillDisconnected(d.reference()) ? new Looked(new Live(d, null, null), null) : Looked.skip(NO_LONGER_NEEDED);
    }

    private static final String NO_LONGER_NEEDED = "no-longer-needed";

    /** With the deadline of now: it may have been moved since the event (S145). */
    private static Looked toDo(Delivery d, Optional<NotificationAudiences.ToDo> t) {
        return t.map(x -> new Looked(new Live(d, x.deadline(), null), null)).orElse(Looked.skip(NO_LONGER_NEEDED));
    }

    private Looked coordination(Delivery d) {
        UUID member = d.members().get(0);
        FgaObject object = FgaObject.member(member);
        boolean record = d.template() == Template.REVIEW_NEEDED;
        if (!permissions.can(d.account(), Relations.REVIEW_AS_SECTION_COORDINATOR, object)
                || (record && !permissions.can(d.account(), Relations.VIEW_HEALTH, object))) {
            return Looked.skip("no-longer-coordinates");
        }
        boolean needed = record ? recipients.awaitsCoordination(d.reference()) : recipients.outsideSectionAge(member);
        return needed ? new Looked(new Live(d, null, null), null) : Looked.skip(NO_LONGER_NEEDED);
    }

    /**
     * Email is the channel that guarantees the delivery: what cannot be silenced goes by email too if the person only
     * wants push and has no phone to get it on, or the push was given up ({@link #emailInstead}).
     */
    private boolean wanted(Delivery d) {
        Topic topic = d.template().topic();
        NotificationPreferencesJdbc.Channels c = preferences.of(d.account(), topic);
        return PUSH.equals(d.channel()) ? c.push()
                : c.email() || (c.push() && !topic.canSilence()
                        && (devices.of(d.account()).isEmpty() || pushMissed(d.notification())));
    }

    private boolean pushMissed(UUID notification) {
        return db.jdbc().sql("""
                select exists (select 1 from notification_delivery where notification_id = ? and channel = 'push'
                  and (status = 'failed' or outcome = 'no-device'))""").param(notification).query(Boolean.class).single();
    }

    /**
     * A push that reached no phone after waiting to be retried: the email had been left out meanwhile because the person
     * only wants push. It comes back and {@link #wanted} decides again; what they silenced stays silenced.
     */
    private void emailInstead(Delivery d, String status, String code) {
        if (PUSH.equals(d.channel()) && ("failed".equals(status) || "no-device".equals(code))) {
            db.jdbc().sql("""
                    update notification_delivery set status = 'pending', outcome = null, finished_at = null, next_attempt_at = ?
                    where notification_id = ? and channel = 'email' and status = 'skipped' and outcome = 'silenced'""")
                    .params(Timestamp.from(clock.instant()), d.notification()).update();
        }
    }

    // --- Channels ----------------------------------------------------------------------------------------------

    /** One message for all of them: its own if they are about the same thing, the generic one of several if not. */
    private Outcome send(UUID id, List<Live> live) {
        Live one = live.get(0);
        Delivery d = one.delivery();
        if (!wanted(d)) {
            return Outcome.skipped("silenced");
        }
        boolean several = live.stream().map(l -> l.delivery().template().kind() + "/" + l.delivery().reference()).distinct().count() > 1;
        Template template = several ? d.template().several() : d.template();
        Language language = accounts.languageOf(d.account()).flatMap(Language::fromLabel).orElse(Language.ES_ES);
        return switch (d.channel()) {
            case PUSH -> push(id, live, template, several ? null : d.reference(), language);
            case EMAIL -> {
                String address = live.stream().map(Live::address).filter(Objects::nonNull).findFirst()
                        .orElseGet(() -> accounts.emailsOf(List.of(d.account())).get(d.account()));
                if (address == null) {
                    yield Outcome.skipped("no-address");
                }
                Template.Text t = template.email(texts, language, values(one));
                email(d, new EmailChannel.Email(address, t.title(), t.body()));
                yield Outcome.SENT;
            }
            default -> throw new IllegalStateException("Unknown channel");
        };
    }

    /**
     * To the families, from the group's mailbox while it works. To the coordination, always from mikraal's address: what
     * tells them that the mailbox is lost cannot depend on it.
     */
    private void email(Delivery d, EmailChannel.Email message) {
        if (d.template().audience() == Template.Audience.COORDINATION) {
            email.send(message);
            return;
        }
        GroupMailbox.Result r = mailbox.send(message);
        if (r.failure() != null && d.attempts() + 1 < MAX_ATTEMPTS) {
            throw r.failure();
        }
        if (r.lost() != null) {
            Map<UUID, Set<UUID>> to = new HashMap<>();
            recipients.groupCoordination().forEach(a -> to.put(a, Set.of()));
            enqueue(new Request(Template.EMAIL_ACCOUNT_DISCONNECTED, "email-account/" + r.lost(), r.lost(), null, to));
        }
        if (!r.sent()) {
            email.send(message);
        }
    }

    private Outcome push(UUID id, List<Live> live, Template template, UUID reference, Language language) {
        Delivery d = live.get(0).delivery();
        Set<UUID> done = d.doneDevices();
        List<DevicesJdbc.Device> to = new ArrayList<>(devices.of(d.account()));
        to.removeIf(x -> done.contains(x.id()));
        RuntimeException failure = null;
        Template.Text t = to.isEmpty() ? null : template.push(texts, language, values(live.get(0)));
        Map<String, String> data = new HashMap<>(Map.of("kind", template.kind(), "screen", template.screen(),
                "groupId", CurrentContext.tenantRequired().toString()));
        if (reference != null) {
            data.put("referenceId", reference.toString());
        }
        for (DevicesJdbc.Device device : to) {
            try {
                PushChannel.Result r = push.send(new PushChannel.Push(id, device.subscription(), t.title(), t.body(), data));
                if (r == PushChannel.Result.UNREGISTERED) {
                    devices.forget(d.account(), device);
                } else {
                    done.add(device.id());
                }
            } catch (RuntimeException e) {
                failure = e;
            }
        }
        if (failure != null) {
            return new Outcome(PENDING, null, failure);
        }
        return done.isEmpty() ? Outcome.skipped("no-device") : Outcome.SENT;
    }

    private Map<Template.Field, String> values(Live l) {
        UUID id = l.delivery().section();
        Map<Template.Field, String> r = new EnumMap<>(Template.Field.class);
        r.put(Template.Field.GROUP, groups.name(CurrentContext.tenantRequired()).orElse(""));
        Families.Section section = id == null ? null : audiences.sections(List.of(id)).get(id);
        r.put(Template.Field.SECTION, section == null ? "" : section.name());
        r.put(Template.Field.DEADLINE, l.deadline() == null ? "" : DAY.format(l.deadline()));
        return r;
    }

    // --- Follow-up ---------------------------------------------------------------------------------------------

    /** Accounts reached by at least one channel, by none, and still waiting. */
    record Reached(int delivered, int undelivered, int inProgress) {
    }

    /** Inside a transaction, while they have not been purged. */
    Reached reached(Template template, UUID reference) {
        return db.jdbc().sql("""
                with reached as (
                  select n.account_id, bool_or(d.status = 'sent') as sent, bool_or(d.status = 'pending') as pending
                  from notification n join notification_delivery d on d.notification_id = n.id
                  where n.kind = ? and n.reference_id = ? group by n.account_id)
                select count(*) filter (where sent), count(*) filter (where not sent and not pending),
                  count(*) filter (where not sent and pending) from reached""")
                .params(template.kind(), reference)
                .query((rs, n) -> new Reached(rs.getInt(1), rs.getInt(2), rs.getInt(3))).single();
    }

    /** Inside a transaction, while they have not been purged: when it was last told, and whom with that key. */
    ActivityNews.Reminded told(Template template, UUID reference, String dedupKey) {
        return db.jdbc().sql("""
                select max(created_at), coalesce(array_agg(account_id) filter (where dedup_key = ?), '{}')
                from notification where kind = ? and reference_id = ?""").params(dedupKey, template.kind(), reference)
                .query((rs, n) -> new ActivityNews.Reminded(rs.getTimestamp(1) == null ? null : rs.getTimestamp(1).toInstant(),
                        Set.of((UUID[]) rs.getArray(2).getArray()))).single();
    }

    // --- Purge -------------------------------------------------------------------------------------------------

    @Override
    public int purge() {
        Timestamp before = Timestamp.from(clock.instant().minus(KEEP_FINISHED));
        int n = 0;
        for (UUID tenant : source.groupIds()) {
            try {
                n += CurrentContext.with(Context.system(tenant), () -> db.tx().inGroupNew(() -> purgeGroup(before)));
            } catch (RuntimeException e) {
                LOG.error("ALERT could not purge the notifications of a group: group={} reason={}", tenant, e.getClass().getSimpleName());
            }
        }
        return n + devices.purge(clock.instant().minus(KEEP_DEVICES));
    }

    /** The totals of a notice or an announcement are kept in it before what they were counted from goes. */
    private int purgeGroup(Timestamp before) {
        for (Template t : List.of(Template.NOTICE, Template.ANNOUNCEMENT)) {
            // Each has its table, of the same name.
            db.jdbc().sql("""
                    with reached as (
                      select n.reference_id, n.account_id, bool_or(d.status = 'sent') as sent, bool_or(d.status = 'pending') as pending
                      from notification n join notification_delivery d on d.notification_id = n.id
                      where n.kind = ? and n.created_at < ? group by n.reference_id, n.account_id),
                    totals as (
                      select reference_id, count(*) filter (where sent) as delivered, count(*) filter (where not sent) as undelivered
                      from reached group by reference_id having not bool_or(pending))
                    update %1$s set delivered = t.delivered, undelivered = t.undelivered
                    from totals t where %1$s.id = t.reference_id and %1$s.delivered is null""".formatted(t.kind()))
                    .params(t.kind(), before).update();
        }
        List<UUID> old = db.jdbc().sql("""
                select n.id from notification n
                where n.created_at < ?
                  and not exists (select 1 from notification_delivery d where d.notification_id = n.id and d.status = 'pending')
                  and (n.kind not in ('notice', 'announcement')
                    or exists (select 1 from notice x where x.id = n.reference_id and x.delivered is not null)
                    or exists (select 1 from announcement x where x.id = n.reference_id and x.delivered is not null))
                order by n.created_at limit ? for update skip locked""")
                .params(before, PURGE_BATCH).query(UUID.class).list();
        UUID[] ids = old.toArray(UUID[]::new);
        db.jdbc().sql("delete from notification_delivery where notification_id = any(?)").param(ids).update();
        return db.jdbc().sql("delete from notification where id = any(?)").param(ids).update();
    }
}
