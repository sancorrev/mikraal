package app.mikraal.activities.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Forbidden;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.activities.api.Announcements;
import app.mikraal.activities.api.BoardTask;
import app.mikraal.activities.api.Notices;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.files.FileLinks;
import app.mikraal.platform.files.UploadedFiles;
import app.mikraal.platform.navigation.Entry;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.platform.outbox.Outbox;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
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

/**
 * Package 11. The group's board, for the families that read it and the group coordination that writes it.
 *
 * <p>A family sees what is published for the whole group or for a section where, today, it has a member whose notices
 * it receives. Everything about days (pinned until, reminder, scheduled for) goes by the group's clock.
 */
class AnnouncementsJdbc implements Announcements, BoardTask, AutoCloseable {

    /** Who writes on the board, for the group or for some section. */
    static final Entry WRITTEN = new Entry(Set.of(Relations.PUBLISH_ANNOUNCEMENTS), Set.of(Relations.PUBLISH_ANNOUNCEMENTS));

    private static final Logger LOG = LoggerFactory.getLogger(AnnouncementsJdbc.class);
    private static final int PAGE = 50;
    static final int MAX_FILES = 5;
    /** When the reminder leaves, on its day. */
    static final LocalTime REMINDER_TIME = LocalTime.of(9, 0);
    private static final int DUE_PER_GROUP = 100;

    private record Row(UUID id, String status, long version, int contentVersion, String title, String text, boolean allSections,
                       List<UUID> sections, LocalDate date, LocalTime start, LocalTime end, String place, boolean confirmation,
                       LocalDate reminderOn, Instant reminderSentAt, Instant publishAt, UUID author, Instant publishedAt,
                       Instant withdrawnAt, Integer families, Integer recipients, Integer notReached, Integer delivered,
                       Integer undelivered) {
    }

    private record Reading(UUID announcement, UUID person, Instant confirmedAt, Integer confirmedVersion) {
    }

    /** What an account can see: its members with the right who are in a section today. */
    private record Reader(UUID account, List<NoticeAudiences.Mine> members) {
        UUID[] sections() {
            return members.stream().map(NoticeAudiences.Mine::sectionId).distinct().toArray(UUID[]::new);
        }

        List<NoticeAudiences.Mine> of(Row a) {
            return members.stream().filter(m -> a.allSections() || a.sections().contains(m.sectionId())).toList();
        }
    }

    private static final String FIELDS = """
            select a.id, a.status, a.version, a.content_version, a.title, a.text, a.all_sections, a.section_ids, a.date, a.start_time,
              a.end_time, a.place, a.request_confirmation, a.reminder_on, a.reminder_sent_at, a.publish_at, a.author_person_id,
              a.published_at, a.withdrawn_at, a.families, a.recipients, a.members_not_reached, a.delivered, a.undelivered
            from announcement a where a.deleted_at is null\s""";
    /** What an account with members in those sections can see: with none, not even what is for the whole group. */
    private static final String VISIBLE = FIELDS + """
            and a.status = 'published' and exists (select 1 from (select ?::uuid[]) m (sections)
              where cardinality(m.sections) > 0 and (a.all_sections or a.section_ids && m.sections))\s""";

    private final ModuleDb db;
    private final Outbox outbox;
    private final NotificationsJdbc notifications;
    private final AnnouncementFilesJdbc files;
    private final NoticeAudiences groups;
    private final Groups info;
    private final Permissions permissions;
    private final FileLinks links;
    private final GroupSource source;
    private final Clock clock;
    private ScheduledExecutorService executor;

    AnnouncementsJdbc(ModuleDb db, Outbox outbox, NotificationsJdbc notifications, AnnouncementFilesJdbc files,
                      NoticeAudiences groups, Groups info, Permissions permissions, FileLinks links, GroupSource source, Clock clock) {
        this.db = db;
        this.outbox = outbox;
        this.notifications = notifications;
        this.files = files;
        this.groups = groups;
        this.info = info;
        this.permissions = permissions;
        this.links = links;
        this.source = source;
        this.clock = clock;
    }

    private static UUID account() {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        CurrentContext.tenantRequired();
        return account;
    }

    private static BusinessError notFound() {
        return new BusinessError("not-found", 404);
    }

    private ZoneId zone() {
        return info.timeZone(CurrentContext.tenantRequired()).orElseThrow();
    }

    private LocalDate today(ZoneId zone) {
        return LocalDate.ofInstant(clock.instant(), zone);
    }

    private Timestamp now() {
        return Timestamp.from(clock.instant());
    }

    // --- Family -----------------------------------------------------------------------------------------------

    private Reader reader(UUID account) {
        List<NoticeAudiences.Mine> mine = groups.mine();
        Set<UUID> allowed = permissions.membersWith(account, Relations.RECEIVES_NOTICES, mine.stream().map(NoticeAudiences.Mine::id).toList());
        return new Reader(account, mine.stream().filter(m -> allowed.contains(m.id()) && m.sectionId() != null).toList());
    }

    @Override
    public Board board(UUID memberId, UUID before) {
        Reader all = reader(account());
        Reader reader = memberId == null ? all
                : new Reader(all.account(), all.members().stream().filter(m -> m.id().equals(memberId)).toList());
        if (memberId != null && reader.members().isEmpty()) {
            throw notFound();
        }
        ZoneId zone = zone();
        LocalDate today = today(zone);
        return db.tx().readOnly(() -> {
            Optional<Row> last = Optional.ofNullable(before).map(b -> visible(b, all).orElseThrow(AnnouncementsJdbc::notFound));
            List<Row> pinned = last.isPresent() ? List.of() : pinned(reader, today);
            String page = " and a.date < ? order by a.date desc, a.published_at desc, a.id desc limit " + (PAGE + 1);
            List<Row> earlier = last.isEmpty()
                    ? db.jdbc().sql(VISIBLE + page).params(reader.sections(), today).query(AnnouncementsJdbc::row).list()
                    : db.jdbc().sql(VISIBLE + "and (a.date, a.published_at, a.id) < (?, ?, ?)" + page)
                            .params(reader.sections(), last.get().date(), Timestamp.from(last.get().publishedAt()), before, today)
                            .query(AnnouncementsJdbc::row).list();
            boolean more = earlier.size() > PAGE;
            List<Shown> shown = shown(pinned, all, zone);
            return new Board(shown, shown(more ? earlier.subList(0, PAGE) : earlier, all, zone),
                    last.isPresent() ? unread(reader, today) : (int) shown.stream().filter(s -> !s.read()).count(), more);
        });
    }

    private List<Row> pinned(Reader reader, LocalDate today) {
        return db.jdbc().sql(VISIBLE + "and a.date >= ? order by a.date, a.start_time nulls first, a.published_at, a.id")
                .params(reader.sections(), today).query(AnnouncementsJdbc::row).list();
    }

    private int unread(Reader reader, LocalDate today) {
        List<UUID> pinned = pinned(reader, today).stream().map(Row::id).toList();
        return pinned.size() - readings(reader.account(), pinned).size();
    }

    private Optional<Row> visible(UUID id, Reader reader) {
        return db.jdbc().sql(VISIBLE + "and a.id = ?").params(reader.sections(), id).query(AnnouncementsJdbc::row).optional();
    }

    private Map<UUID, Reading> readings(UUID account, Collection<UUID> announcements) {
        Map<UUID, Reading> r = new LinkedHashMap<>();
        db.jdbc().sql("""
                select announcement_id, person_id, confirmed_at, confirmed_version from announcement_reading
                where account_id = ? and announcement_id = any(?)""")
                .params(account, announcements.toArray(UUID[]::new)).query(AnnouncementsJdbc::reading).list()
                .forEach(x -> r.put(x.announcement(), x));
        return r;
    }

    private List<Shown> shown(List<Row> rows, Reader reader, ZoneId zone) {
        if (rows.isEmpty()) {
            return List.of();
        }
        List<UUID> ids = rows.stream().map(Row::id).toList();
        Map<UUID, Reading> readings = readings(reader.account(), ids);
        Map<UUID, List<Attachment>> attachments = files.of(ids);
        Map<UUID, Families.Section> sections = groups.sections(rows.stream().flatMap(r -> r.sections().stream()).distinct().toList());
        LocalDate today = today(zone);
        return rows.stream().map(a -> {
            Reading r = readings.get(a.id());
            return new Shown(a.id(), a.contentVersion(), a.title(), a.text(), a.allSections(), sections(a, sections), a.date(),
                    !a.date().isBefore(today), a.publishedAt(), calendar(a, zone), attachments.getOrDefault(a.id(), List.of()),
                    reader.of(a).stream().map(m -> new Notices.Member(m.id(), m.name(), m.isMe())).toList(), r != null,
                    a.confirmation(), r == null ? null : r.confirmedAt(),
                    r != null && r.confirmedVersion() != null && r.confirmedVersion() < a.contentVersion());
        }).toList();
    }

    private static CalendarEntry calendar(Row a, ZoneId zone) {
        return new CalendarEntry(a.title(), a.date(), at(a.date(), a.start(), zone), at(a.date(), a.end(), zone), zone.getId(), a.place());
    }

    /** A time the clock skips is taken an hour later, and one it repeats, the first time. */
    private static Instant at(LocalDate day, LocalTime time, ZoneId zone) {
        return time == null ? null : day.atTime(time).atZone(zone).toInstant();
    }

    private static List<Notices.Section> sections(Row a, Map<UUID, Families.Section> all) {
        return all.values().stream().filter(s -> a.sections().contains(s.id()))
                .map(s -> new Notices.Section(s.id(), s.name(), s.type())).toList();
    }

    @Override
    public Shown view(UUID id) {
        Reader reader = reader(account());
        ZoneId zone = zone();
        return db.tx().readOnly(() -> shown(List.of(visible(id, reader).orElseThrow(AnnouncementsJdbc::notFound)), reader, zone).get(0));
    }

    @Override
    public Shown markRead(UUID id) {
        Reader reader = reader(account());
        UUID person = me();
        ZoneId zone = zone();
        return db.tx().inGroup(() -> {
            Row a = visible(id, reader).orElseThrow(AnnouncementsJdbc::notFound);
            read(id, reader.account(), person);
            return shown(List.of(a), reader, zone).get(0);
        });
    }

    private void read(UUID id, UUID account, UUID person) {
        db.jdbc().sql("""
                insert into announcement_reading (tenant_id, announcement_id, account_id, person_id, read_at)
                values (?, ?, ?, ?, ?) on conflict do nothing""")
                .params(CurrentContext.tenantRequired(), id, account, person, now()).update();
    }

    private UUID me() {
        return groups.me().map(NoticeAudiences.PersonName::personId).orElse(null);
    }

    @Override
    public Shown confirm(UUID id, int version) {
        Reader reader = reader(account());
        UUID person = me();
        ZoneId zone = zone();
        return db.tx().inGroup(() -> {
            // Against an edit at the same time: what is confirmed is what is there.
            db.jdbc().sql("select id from announcement where id = ? for share").param(id).query(UUID.class).optional();
            Row a = visible(id, reader).orElseThrow(AnnouncementsJdbc::notFound);
            if (!a.confirmation()) {
                throw new BusinessError("confirmation-not-requested", 409);
            }
            if (a.contentVersion() != version) {
                throw changed(a.contentVersion());
            }
            read(id, reader.account(), person);
            int confirmed = db.jdbc().sql("""
                    update announcement_reading set confirmed_at = ?, confirmed_version = ?, person_id = ?
                    where announcement_id = ? and account_id = ? and confirmed_version is distinct from ?""")
                    .params(now(), version, person, id, reader.account(), version).update();
            if (confirmed > 0) {
                outbox.publish(Event.of("activities.reading-confirmed.v1", Map.of("announcementId", id.toString(),
                        "accountId", reader.account().toString(), "version", version)));
            }
            return shown(List.of(a), reader, zone).get(0);
        });
    }

    private static BusinessError changed(long version) {
        return new BusinessError("announcement-changed", 409, Map.of("version", version));
    }

    // --- The family home --------------------------------------------------------------------------------------

    /** What the home needs of the board. {@code confirm}: it asks for a confirmation the account has not given. */
    record HomeItem(UUID id, String title, LocalDate date, Instant publishedAt, boolean read, boolean confirm,
                    List<NoticeAudiences.Mine> members) {
    }

    record Home(List<HomeItem> pinned, List<Set<UUID>> unreadNotices) {
        static final Home EMPTY = new Home(List.of(), List.of());
    }

    /** On the most used screen: with nothing to show, a single query and no question to the permissions. */
    Home home() {
        UUID account = account();
        // A day of margin for any time zone; the exact one is looked at only if there is something.
        LocalDate around = LocalDate.ofInstant(clock.instant(), ZoneId.of("UTC")).minusDays(1);
        // The unread notices, and a row without members if there may be something pinned.
        List<Optional<Set<UUID>>> found = db.tx().readOnly(() -> db.jdbc().sql("""
                select r.member_ids from notice_recipient r join notice n on n.id = r.notice_id and n.deleted_at is null
                where r.account_id = ? and r.read_at is null
                union all select null where exists (
                  select 1 from announcement where status = 'published' and date >= ? and deleted_at is null)""")
                .params(account, around)
                .query((rs, n) -> Optional.ofNullable(rs.getArray(1)).map(AnnouncementsJdbc::ids)).list());
        List<Set<UUID>> notices = found.stream().flatMap(Optional::stream).toList();
        boolean announcements = found.size() > notices.size();
        if (!announcements && notices.isEmpty()) {
            return Home.EMPTY;
        }
        List<NoticeAudiences.Mine> mine = groups.mine();
        Set<UUID> allowed = permissions.membersWith(account, Relations.RECEIVES_NOTICES, mine.stream().map(NoticeAudiences.Mine::id).toList());
        List<Set<UUID>> unread = notices.stream().map(m -> {
            Set<UUID> r = new HashSet<>(m);
            r.retainAll(allowed);
            return r;
        }).filter(m -> !m.isEmpty()).toList();
        Reader reader = new Reader(account, mine.stream().filter(m -> allowed.contains(m.id()) && m.sectionId() != null).toList());
        if (!announcements || reader.members().isEmpty()) {
            return new Home(List.of(), unread);
        }
        LocalDate today = today(zone());
        return db.tx().readOnly(() -> {
            List<Row> pinned = pinned(reader, today);
            Map<UUID, Reading> readings = readings(account, pinned.stream().map(Row::id).toList());
            return new Home(pinned.stream().map(a -> {
                Reading r = readings.get(a.id());
                return new HomeItem(a.id(), a.title(), a.date(), a.publishedAt(), r != null,
                        a.confirmation() && (r == null || r.confirmedAt() == null), reader.of(a));
            }).toList(), unread);
        });
    }

    // --- Kraal ------------------------------------------------------------------------------------------------

    /**
     * What an account writes on the board: everything (the secretary, the group coordination) or only what is for
     * sections it coordinates and nobody else. {@code sections}, of the active group.
     */
    private record Writer(UUID account, boolean everything, Map<UUID, Families.Section> sections) {
        boolean of(boolean allSections, Collection<UUID> to) {
            return everything || (!allSections && !to.isEmpty() && sections.keySet().containsAll(to));
        }

        boolean of(Row a) {
            return of(a.allSections(), a.sections());
        }
    }

    /** Outside the transaction. Empty if it writes for nobody. */
    private Optional<Writer> writer(UUID account) {
        boolean everything = permissions.can(account, Relations.PUBLISH_ANNOUNCEMENTS, FgaObject.group(CurrentContext.tenantRequired()));
        Map<UUID, Families.Section> sections = groups.sections(permissions.objectsWith(account, Relations.PUBLISH_ANNOUNCEMENTS, "section"));
        return everything || !sections.isEmpty() ? Optional.of(new Writer(account, everything, sections)) : Optional.empty();
    }

    private Writer writer() {
        return writer(account()).orElseThrow(Forbidden::new);
    }

    /** Inside the transaction. One that is also for others answers like a missing one. */
    private Row written(Writer w, UUID id, boolean lock) {
        return find(id, lock).filter(w::of).orElseThrow(AnnouncementsJdbc::notFound);
    }

    /** Nobody writes for a section that is not theirs, nor takes theirs to it. */
    private static void requireFor(Writer w, Content c) {
        if (!w.of(c.allSections(), c.sectionIds())) {
            throw new Forbidden();
        }
    }

    @Override
    public ManagedPage list(String status, UUID before) {
        Writer w = writer();
        ZoneId zone = zone();
        return db.tx().readOnly(() -> {
            if (before != null) {
                written(w, before, false);
            }
            List<Row> page = db.jdbc().sql(FIELDS + """
                    and (? or (not a.all_sections and a.section_ids <@ ?::uuid[]))
                    and (?::text is null or a.status = ?)
                    and (?::uuid is null or (a.created_at, a.id) < (select b.created_at, b.id from announcement b where b.id = ?))
                    order by a.created_at desc, a.id desc limit ?""")
                    .params(w.everything(), w.sections().keySet().toArray(UUID[]::new), status, status, before, before, PAGE + 1)
                    .query(AnnouncementsJdbc::row).list();
            boolean more = page.size() > PAGE;
            return new ManagedPage(managed(more ? page.subList(0, PAGE) : page, zone), more, new WritesFor(w.everything(),
                    w.sections().values().stream().map(x -> new Notices.Section(x.id(), x.name(), x.type())).toList()));
        });
    }

    private Optional<Row> find(UUID id, boolean lock) {
        return db.jdbc().sql(FIELDS + "and a.id = ?" + (lock ? " for update" : "")).param(id).query(AnnouncementsJdbc::row).optional();
    }

    private List<Managed> managed(List<Row> rows, ZoneId zone) {
        Map<UUID, List<Attachment>> attachments = files.of(rows.stream().map(Row::id).toList());
        Map<UUID, Families.Section> sections = groups.sections(rows.stream().flatMap(r -> r.sections().stream()).distinct().toList());
        Map<UUID, NoticeAudiences.PersonName> names = groups.people(rows.stream().map(Row::author).filter(Objects::nonNull).distinct().toList());
        LocalDate today = today(zone);
        return rows.stream().map(a -> {
            List<Attachment> of = attachments.getOrDefault(a.id(), List.of());
            return new Managed(a.id(), a.version(), a.status(), content(a, of.stream().map(Attachment::id).toList()), sections(a, sections),
                    PUBLISHED.equals(a.status()) && !a.date().isBefore(today), a.reminderSentAt(),
                    SCHEDULED.equals(a.status()) ? LocalDateTime.ofInstant(a.publishAt(), zone) : null, a.publishedAt(), a.withdrawnAt(),
                    sender(names.get(a.author())), of);
        }).toList();
    }

    private Managed managed(UUID id, ZoneId zone) {
        return managed(List.of(find(id, false).orElseThrow(AnnouncementsJdbc::notFound)), zone).get(0);
    }

    private static Content content(Row a, List<UUID> files) {
        return new Content(a.title(), a.text(), a.allSections(), a.sections(), a.date(), a.start(), a.end(), a.place(), a.confirmation(),
                a.reminderOn(), files);
    }

    private static Notices.Sender sender(NoticeAudiences.PersonName p) {
        return p == null ? null : new Notices.Sender(p.name(), p.surnames());
    }

    @Override
    public Detail detail(UUID id) {
        Writer w = writer();
        ZoneId zone = zone();
        Row a = db.tx().readOnly(() -> written(w, id, false));
        Audience audience;
        if (a.publishedAt() == null) {
            NoticeAudiences.Reach r = groups.reach(a.allSections(), a.sections());
            audience = new Audience(r.families(), r.membersByAccount().size(), r.membersNotReached());
        } else {
            audience = new Audience(a.families(), a.recipients(), a.notReached());
        }
        return db.tx().readOnly(() -> {
            List<Reading> readings = db.jdbc().sql("""
                    select announcement_id, person_id, confirmed_at, confirmed_version from announcement_reading
                    where announcement_id = ? order by confirmed_at, account_id""")
                    .param(id).query(AnnouncementsJdbc::reading).list();
            List<Reading> confirmed = readings.stream().filter(r -> r.confirmedAt() != null).toList();
            Map<UUID, NoticeAudiences.PersonName> names = groups.people(confirmed.stream().map(Reading::person).filter(Objects::nonNull).toList());
            NotificationsJdbc.Reached to = a.publishedAt() == null ? new NotificationsJdbc.Reached(0, 0, 0)
                    : notifications.reached(Template.ANNOUNCEMENT, id);
            return new Detail(managed(List.of(a), zone).get(0), audience,
                    new FollowUp(a.delivered() == null ? to.delivered() : a.delivered(), a.undelivered() == null ? to.undelivered() : a.undelivered(),
                            to.inProgress(), readings.size(), confirmed.size()),
                    confirmed.stream().map(r -> new Confirmation(sender(names.get(r.person())), r.confirmedAt(),
                            r.confirmedVersion() < a.contentVersion())).toList());
        });
    }

    private static BusinessError invalid(List<String> fields) {
        return new BusinessError("invalid-request", 400, Map.of("fields", fields));
    }

    private static String clean(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }

    /** The content on its own, without looking at the calendar. Returns it as it is stored. */
    private Content checked(Content c) {
        List<String> wrong = new ArrayList<>();
        String title = clean(c.title());
        if (title == null || title.length() > 120 || title.chars().anyMatch(Character::isISOControl)) {
            wrong.add("title");
        }
        String text = clean(c.text());
        if (text == null || text.length() > 4000 || text.indexOf('\0') >= 0) {
            wrong.add("text");
        }
        List<UUID> sections = c.sectionIds() == null ? List.of() : c.sectionIds();
        if (sections.stream().anyMatch(Objects::isNull) || new HashSet<>(sections).size() != sections.size() || c.allSections() != sections.isEmpty()
                || groups.sections(sections).size() != sections.size()) {
            wrong.add("sectionIds");
        }
        if (c.date() == null) {
            wrong.add("date");
        }
        if (c.endTime() != null && (c.startTime() == null || !c.endTime().isAfter(c.startTime()))) {
            wrong.add("endTime");
        }
        String place = clean(c.place());
        if (place != null && (place.length() > 200 || place.chars().anyMatch(Character::isISOControl))) {
            wrong.add("place");
        }
        if (c.reminderOn() != null && c.date() != null && c.reminderOn().isAfter(c.date())) {
            wrong.add("reminderOn");
        }
        List<UUID> attached = c.fileIds() == null ? List.of() : c.fileIds();
        if (attached.stream().anyMatch(Objects::isNull) || attached.size() > MAX_FILES || new HashSet<>(attached).size() != attached.size()) {
            wrong.add("fileIds");
        }
        if (!wrong.isEmpty()) {
            throw invalid(wrong);
        }
        return new Content(title, text, c.allSections(), List.copyOf(sections), c.date(), c.startTime(), c.endTime(), place,
                c.requestConfirmation(), c.reminderOn(), List.copyOf(attached));
    }

    /** What the days have to keep to: the announcement is for the day it appears or later, and its reminder comes after. */
    private static List<String> days(LocalDate date, LocalDate reminderOn, LocalDate appears) {
        List<String> wrong = new ArrayList<>();
        if (date.isBefore(appears)) {
            wrong.add("date");
        }
        if (reminderOn != null && !reminderOn.isAfter(appears)) {
            wrong.add("reminderOn");
        }
        return wrong;
    }

    @Override
    public Managed create(UUID id, Content content) {
        Writer w = writer();
        UUID account = w.account();
        if (id == null) {
            throw invalid(List.of("id"));
        }
        Content c = checked(content);
        requireFor(w, c);
        ZoneId zone = zone();
        UUID person = me();
        files.check(c.fileIds(), id);
        return db.tx().inGroup(() -> {
            db.jdbc().sql("select pg_advisory_xact_lock(hashtextextended(?, 0))").param("announcement/" + id).query((rs, n) -> 1).list();
            if (find(id, false).isPresent()) {
                Managed existing = managed(id, zone);
                if (!existing.content().equals(c)) {
                    throw new BusinessError("conflict", 409);
                }
                return existing;
            }
            List<String> wrong = days(c.date(), c.reminderOn(), today(zone));
            if (!wrong.isEmpty()) {
                throw invalid(wrong);
            }
            int created = db.jdbc().sql("""
                    insert into announcement (id, tenant_id, status, title, text, all_sections, section_ids, date, start_time, end_time,
                      place, request_confirmation, reminder_on, author_account_id, author_person_id, created_at, updated_at)
                    values (?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(id, CurrentContext.tenantRequired(), c.title(), c.text(), c.allSections(), c.sectionIds().toArray(UUID[]::new),
                            c.date(), c.startTime(), c.endTime(), c.place(), c.requestConfirmation(), c.reminderOn(), account, person,
                            now(), now()).update();
            if (created == 0) {
                throw new BusinessError("conflict", 409); // The id exists in another group.
            }
            files.attach(c.fileIds(), id);
            return managed(id, zone);
        });
    }

    @Override
    public Managed edit(UUID id, long version, Content content) {
        Writer w = writer();
        Content c = checked(content);
        ZoneId zone = zone();
        // Before touching any file: whose announcement it is.
        db.tx().readOnly(() -> written(w, id, false));
        requireFor(w, c);
        files.check(c.fileIds(), id);
        return db.tx().inGroup(() -> {
            Row a = written(w, id, true);
            if (WITHDRAWN.equals(a.status())) {
                throw new BusinessError("announcement-withdrawn", 409);
            }
            if (a.version() != version) {
                throw changed(a.version());
            }
            List<UUID> attached = files.of(List.of(id)).getOrDefault(id, List.of()).stream().map(Attachment::id).toList();
            Content before = content(a, attached);
            if (before.equals(c)) {
                return managed(id, zone);
            }
            if (PUBLISHED.equals(a.status())) {
                requireSameWhatIsFixed(a, c);
            }
            LocalDate appears = SCHEDULED.equals(a.status()) ? LocalDate.ofInstant(a.publishAt(), zone) : today(zone);
            List<String> wrong = days(c.date(), c.reminderOn(), appears);
            if (c.date().equals(a.date())) {
                wrong.remove("date");
            }
            if (Objects.equals(c.reminderOn(), a.reminderOn())) {
                wrong.remove("reminderOn");
            }
            if (!wrong.isEmpty()) {
                throw invalid(wrong);
            }
            boolean read = !new Content(c.title(), c.text(), a.allSections(), a.sections(), c.date(), c.startTime(), c.endTime(), c.place(),
                    a.confirmation(), a.reminderOn(), c.fileIds()).equals(before);
            db.jdbc().sql("""
                    update announcement set title = ?, text = ?, all_sections = ?, section_ids = ?, date = ?, start_time = ?, end_time = ?,
                      place = ?, request_confirmation = ?, reminder_on = ?, updated_at = ?, version = version + 1,
                      content_version = content_version + ? where id = ?""")
                    .params(c.title(), c.text(), c.allSections(), c.sectionIds().toArray(UUID[]::new), c.date(), c.startTime(), c.endTime(),
                            c.place(), c.requestConfirmation(), c.reminderOn(), now(), read ? 1 : 0, id).update();
            files.attach(c.fileIds(), id);
            return managed(id, zone);
        });
    }

    /** Whoever already has it was told on those terms. */
    private static void requireSameWhatIsFixed(Row a, Content c) {
        List<String> fixed = new ArrayList<>();
        if (a.allSections() != c.allSections() || !new HashSet<>(a.sections()).equals(new HashSet<>(c.sectionIds()))) {
            fixed.add("sectionIds");
        }
        if (a.confirmation() != c.requestConfirmation()) {
            fixed.add("requestConfirmation");
        }
        if (a.reminderSentAt() != null && !Objects.equals(a.reminderOn(), c.reminderOn())) {
            fixed.add("reminderOn");
        }
        if (!fixed.isEmpty()) {
            throw new BusinessError("announcement-field-fixed", 409, Map.of("fields", fixed));
        }
    }

    @Override
    public Managed publish(UUID id, long version, LocalDateTime publishAt) {
        Writer w = writer();
        ZoneId zone = zone();
        Instant at = publishAt == null ? null : publishAt.atZone(zone).toInstant();
        return db.tx().inGroup(() -> {
            Row a = written(w, id, true);
            // A retry, whatever version it carries.
            if (PUBLISHED.equals(a.status()) || (SCHEDULED.equals(a.status()) && a.publishAt().equals(at))) {
                return managed(id, zone);
            }
            AnnouncementStateMachine.check(a.status(), at == null ? PUBLISHED : SCHEDULED);
            if (a.version() != version) {
                throw changed(a.version());
            }
            if (at != null && !at.isAfter(clock.instant())) {
                throw invalid(List.of("publishAt"));
            }
            List<String> wrong = days(a.date(), a.reminderOn(), at == null ? today(zone) : LocalDate.ofInstant(at, zone));
            if (!wrong.isEmpty()) {
                throw invalid(wrong);
            }
            if (at == null) {
                appear(a);
            } else {
                db.jdbc().sql("update announcement set status = 'scheduled', publish_at = ?, updated_at = ?, version = version + 1 where id = ?")
                        .params(Timestamp.from(at), now(), id).update();
            }
            return managed(id, zone);
        });
    }

    /** With the row locked: it appears on the board, and whoever it is for is told. */
    private void appear(Row a) {
        NoticeAudiences.Reach to = groups.reach(a.allSections(), a.sections());
        db.jdbc().sql("""
                update announcement set status = 'published', published_at = ?, updated_at = ?, version = version + 1, families = ?,
                  recipients = ?, members_not_reached = ? where id = ?""")
                .params(now(), now(), to.families(), to.membersByAccount().size(), to.membersNotReached(), a.id()).update();
        notifications.enqueue(new NotificationsJdbc.Request(Template.ANNOUNCEMENT, "announcement/" + a.id(), a.id(), null,
                to.membersByAccount()));
        outbox.publish(Event.of("activities.announcement-published.v1", Map.of("announcementId", a.id().toString(),
                "allSections", a.allSections(), "sectionIds", a.sections().stream().map(UUID::toString).toList())));
    }

    /** What waits in the queue is looked at again when it leaves, and a withdrawn one tells nothing. */
    @Override
    public Managed withdraw(UUID id) {
        Writer w = writer();
        ZoneId zone = zone();
        return db.tx().inGroup(() -> {
            Row a = written(w, id, true);
            if (!WITHDRAWN.equals(a.status())) {
                AnnouncementStateMachine.check(a.status(), WITHDRAWN);
                db.jdbc().sql("update announcement set status = 'withdrawn', withdrawn_at = ?, updated_at = ?, version = version + 1 where id = ?")
                        .params(now(), now(), id).update();
            }
            return managed(id, zone);
        });
    }

    // --- Files ------------------------------------------------------------------------------------------------

    @Override
    public Upload startUpload(UUID id, String mimeType, long size, String name) {
        UUID account = writer().account();
        if (id == null) {
            throw invalid(List.of("id"));
        }
        return files.start(account, id, mimeType, size, name);
    }

    @Override
    public Link familyLink(UUID id, UUID fileId) {
        Reader reader = reader(account());
        db.tx().readOnly(() -> visible(id, reader).flatMap(a -> attached(id, fileId)).orElseThrow(AnnouncementsJdbc::notFound));
        return link(reader.account(), fileId);
    }

    @Override
    public Link kraalLink(UUID id, UUID fileId) {
        Writer w = writer();
        db.tx().readOnly(() -> {
            written(w, id, false);
            return attached(id, fileId).orElseThrow(AnnouncementsJdbc::notFound);
        });
        return link(w.account(), fileId);
    }

    private Optional<AnnouncementFilesJdbc.Row> attached(UUID id, UUID fileId) {
        return files.row(fileId).filter(f -> id.equals(f.announcement()));
    }

    private Link link(UUID account, UUID fileId) {
        FileLinks.Claims c = links.issue(fileId, CurrentContext.tenantRequired(), account, UploadedFiles.LINK_VALIDITY);
        return new Link(links.token(c), c.expiresAt());
    }

    @Override
    public Optional<Opened> open(String token) {
        return links.verify(token).flatMap(c -> CurrentContext.with(Context.ofAccount(c.accountId(), c.tenantId()), () ->
                db.tx().readOnly(() -> files.row(c.fileId())).map(f -> {
                    // The permission is checked again: a right withdrawn in the meantime, or the announcement, closes the link.
                    boolean can = f.announcement() != null
                            && (writes(f.announcement(), c.accountId())
                                || seen(f.announcement(), reader(c.accountId())));
                    if (!can) {
                        throw new BusinessError("link-expired", 403);
                    }
                    return files.open(f);
                })));
    }

    private boolean writes(UUID id, UUID account) {
        return writer(account).map(w -> db.tx().readOnly(() -> find(id, false)).filter(w::of).isPresent()).orElse(false);
    }

    private boolean seen(UUID id, Reader reader) {
        return db.tx().readOnly(() -> visible(id, reader)).isPresent();
    }

    // --- On its own -------------------------------------------------------------------------------------------

    synchronized void start(Duration interval) {
        executor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "board");
            t.setDaemon(true);
            return t;
        });
        executor.scheduleWithFixedDelay(() -> {
            try {
                run();
            } catch (RuntimeException e) {
                LOG.error("ALERT could not go through the board: {}", e.getClass().getSimpleName());
            }
        }, interval.toMillis(), interval.toMillis(), TimeUnit.MILLISECONDS);
        executor.scheduleWithFixedDelay(() -> {
            try {
                purgeUploads();
            } catch (RuntimeException e) {
                LOG.error("ALERT could not delete the unused attachments: {}", e.getClass().getSimpleName());
            }
        }, 60, 60, TimeUnit.MINUTES);
    }

    @Override
    public synchronized void close() {
        if (executor != null) {
            executor.shutdownNow();
            executor = null;
        }
    }

    @Override
    public int purgeUploads() {
        return files.purge();
    }

    @Override
    public int run() {
        int n = 0;
        for (UUID tenant : source.groupIds()) {
            try {
                n += CurrentContext.with(Context.system(tenant), this::runGroup);
            } catch (RuntimeException e) {
                LOG.error("ALERT could not go through the board of a group: group={} reason={}", tenant, e.getClass().getSimpleName());
            }
        }
        return n;
    }

    /** Each one in its transaction, with its row locked: two instances never do the same one. */
    private int runGroup() {
        ZoneId zone = zone();
        int n = 0;
        while (n < DUE_PER_GROUP && db.tx().inGroupNew(this::publishNext)) {
            n++;
        }
        while (n < DUE_PER_GROUP && db.tx().inGroupNew(() -> remindNext(zone))) {
            n++;
        }
        return n;
    }

    private boolean publishNext() {
        Optional<Row> due = db.jdbc().sql(FIELDS + "and a.status = 'scheduled' and a.publish_at <= ? order by a.publish_at, a.id limit 1 for update skip locked")
                .param(now()).query(AnnouncementsJdbc::row).optional();
        due.ifPresent(this::appear);
        return due.isPresent();
    }

    /** One that should have left while nothing was running still leaves, if its date has not passed. */
    private boolean remindNext(ZoneId zone) {
        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), zone);
        LocalDate until = now.toLocalTime().isBefore(REMINDER_TIME) ? now.toLocalDate().minusDays(1) : now.toLocalDate();
        Optional<Row> due = db.jdbc().sql(FIELDS + """
                and a.status = 'published' and a.reminder_sent_at is null and a.reminder_on <= ? and a.date >= ?
                order by a.reminder_on, a.id limit 1 for update skip locked""")
                .params(until, now.toLocalDate()).query(AnnouncementsJdbc::row).optional();
        due.ifPresent(a -> {
            db.jdbc().sql("update announcement set reminder_sent_at = ? where id = ?").params(now(), a.id()).update();
            notifications.enqueue(new NotificationsJdbc.Request(Template.ANNOUNCEMENT_REMINDER, "announcement-reminder/" + a.id(), a.id(),
                    null, groups.reach(a.allSections(), a.sections()).membersByAccount()));
        });
        return due.isPresent();
    }

    // --- Rows -------------------------------------------------------------------------------------------------

    private static Set<UUID> ids(java.sql.Array a) {
        try {
            return Set.of((UUID[]) a.getArray());
        } catch (SQLException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toInstant();
    }

    private static Row row(ResultSet rs, int n) throws SQLException {
        return new Row(rs.getObject("id", UUID.class), rs.getString("status"), rs.getLong("version"), rs.getInt("content_version"),
                rs.getString("title"), rs.getString("text"), rs.getBoolean("all_sections"),
                List.of((UUID[]) rs.getArray("section_ids").getArray()), rs.getObject("date", LocalDate.class),
                rs.getObject("start_time", LocalTime.class), rs.getObject("end_time", LocalTime.class), rs.getString("place"),
                rs.getBoolean("request_confirmation"), rs.getObject("reminder_on", LocalDate.class), instant(rs, "reminder_sent_at"),
                instant(rs, "publish_at"), rs.getObject("author_person_id", UUID.class), instant(rs, "published_at"),
                instant(rs, "withdrawn_at"), (Integer) rs.getObject("families"), (Integer) rs.getObject("recipients"),
                (Integer) rs.getObject("members_not_reached"), (Integer) rs.getObject("delivered"), (Integer) rs.getObject("undelivered"));
    }

    private static Reading reading(ResultSet rs, int n) throws SQLException {
        Instant confirmed = instant(rs, "confirmed_at");
        return new Reading(rs.getObject("announcement_id", UUID.class), rs.getObject("person_id", UUID.class), confirmed,
                (Integer) rs.getObject("confirmed_version"));
    }
}
