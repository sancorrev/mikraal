package app.mikraal.activities.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Forbidden;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.activities.api.Notices;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.navigation.Entry;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;

/** Package 11. Notices of a section, for the family that receives them and for the kraal that sends them. */
class NoticesJdbc implements Notices {

    /** Who sees what was sent to some section. */
    static final Entry SENT = new Entry(Set.of(), Set.of(Relations.VIEW_NOTICES));

    private static final int PAGE = 50;
    private static final int MAX_TEXT = 2000;

    private record Row(UUID id, UUID section, String text, UUID senderAccount, UUID senderPerson, Instant sentAt, int families,
                       int recipients, int membersNotReached) {
    }

    private record Receipt(Row notice, List<UUID> members, boolean read) {
    }

    private record Progress(int delivered, int undelivered, int inProgress, int read) {
        static final Progress NONE = new Progress(0, 0, 0, 0);
    }

    private static final String FIELDS = "n.id, n.section_id, n.text, n.sender_account_id, n.sender_person_id, n.sent_at, n.families, "
            + "n.recipients, n.members_not_reached";

    private final ModuleDb db;
    private final Outbox outbox;
    private final NotificationsJdbc notifications;
    private final NoticeAudiences groups;
    private final Permissions permissions;
    private final Clock clock;

    NoticesJdbc(ModuleDb db, Outbox outbox, NotificationsJdbc notifications, NoticeAudiences groups, Permissions permissions,
                Clock clock) {
        this.db = db;
        this.outbox = outbox;
        this.notifications = notifications;
        this.groups = groups;
        this.permissions = permissions;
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

    // --- Family -----------------------------------------------------------------------------------------------

    /**
     * The members whose notices the account receives today. A notice sent when it still had the right stops being shown
     * if the right is withdrawn (custody).
     */
    private UUID[] mine(UUID account) {
        return permissions.objectsWith(account, Relations.RECEIVES_NOTICES, "member").toArray(UUID[]::new);
    }

    @Override
    public ReceivedPage received(UUID memberId, UUID before) {
        UUID account = account();
        UUID[] all = mine(account);
        if (memberId != null && !List.of(all).contains(memberId)) {
            throw notFound();
        }
        UUID[] members = memberId == null ? all : new UUID[] {memberId};
        return db.tx().readOnly(() -> {
            if (memberId != null && groups.people(List.of(memberId)).isEmpty()) {
                throw notFound(); // Theirs, but of another group.
            }
            requireExists(before);
            List<Receipt> page = db.jdbc().sql("select " + FIELDS + """
                    , r.member_ids, r.read_at is not null
                    from notice_recipient r join notice n on n.id = r.notice_id
                    where r.account_id = ? and r.member_ids && ? and n.deleted_at is null
                      and (?::uuid is null or (n.sent_at, n.id) < (select b.sent_at, b.id from notice b where b.id = ?))
                    order by n.sent_at desc, n.id desc limit ?""")
                    .params(account, members, before, before, PAGE + 1).query(NoticesJdbc::receipt).list();
            int unread = db.jdbc().sql("""
                    select count(*) from notice_recipient r join notice n on n.id = r.notice_id
                    where r.account_id = ? and r.member_ids && ? and r.read_at is null and n.deleted_at is null""")
                    .params(account, members).query(Integer.class).single();
            boolean more = page.size() > PAGE;
            return new ReceivedPage(views(more ? page.subList(0, PAGE) : page, all), unread, more);
        });
    }

    @Override
    public Received received(UUID id) {
        UUID account = account();
        UUID[] members = mine(account);
        return db.tx().readOnly(() -> views(List.of(receipt(id, account, members)), members).get(0));
    }

    @Override
    public Received markRead(UUID id) {
        UUID account = account();
        UUID[] members = mine(account);
        return db.tx().inGroup(() -> {
            receipt(id, account, members);
            db.jdbc().sql("update notice_recipient set read_at = ? where notice_id = ? and account_id = ? and read_at is null")
                    .params(Timestamp.from(clock.instant()), id, account).update();
            return views(List.of(receipt(id, account, members)), members).get(0);
        });
    }

    private Receipt receipt(UUID id, UUID account, UUID[] members) {
        return db.jdbc().sql("select " + FIELDS + """
                , r.member_ids, r.read_at is not null
                from notice_recipient r join notice n on n.id = r.notice_id
                where r.notice_id = ? and r.account_id = ? and r.member_ids && ? and n.deleted_at is null""")
                .params(id, account, members).query(NoticesJdbc::receipt).optional().orElseThrow(NoticesJdbc::notFound);
    }

    private List<Received> views(List<Receipt> receipts, UUID[] mine) {
        Set<UUID> allowed = new HashSet<>(List.of(mine));
        Set<UUID> people = new HashSet<>();
        receipts.forEach(r -> {
            people.addAll(r.members());
            Optional.ofNullable(r.notice().senderPerson()).ifPresent(people::add);
        });
        Map<UUID, NoticeAudiences.PersonName> names = groups.people(people);
        Map<UUID, Families.Section> sections = groups.sections(receipts.stream().map(r -> r.notice().section()).distinct().toList());
        UUID me = groups.me().map(NoticeAudiences.PersonName::personId).orElse(null);
        return receipts.stream().map(r -> new Received(r.notice().id(), section(sections.get(r.notice().section())), r.notice().text(),
                sender(names.get(r.notice().senderPerson())), r.notice().sentAt(), r.read(),
                r.members().stream().filter(allowed::contains).filter(names::containsKey)
                        .map(m -> new Member(m, names.get(m).name(), m.equals(me)))
                        .sorted(Comparator.comparing(Member::name)).toList())).toList();
    }

    // --- Kraal ------------------------------------------------------------------------------------------------

    /** The sections of the active group on which the account has the relation; {@code Forbidden} if none. */
    private Map<UUID, Families.Section> sectionsWith(UUID account, String relation) {
        Map<UUID, Families.Section> r = groups.sections(permissions.objectsWith(account, relation, "section"));
        if (r.isEmpty()) {
            throw new Forbidden();
        }
        return r;
    }

    @Override
    public List<Audience> audiences() {
        return sectionsWith(account(), Relations.SEND_NOTICES).keySet().stream()
                .map(s -> groups.ofSection(s).orElseThrow(NoticesJdbc::notFound)).map(NoticesJdbc::audience).toList();
    }

    @Override
    public Sent send(NewNotice n) {
        UUID account = account();
        List<String> wrong = new ArrayList<>();
        if (n.id() == null) {
            wrong.add("id");
        }
        if (n.sectionId() == null) {
            wrong.add("sectionId");
        }
        if (n.text() == null || n.text().isBlank() || n.text().length() > MAX_TEXT || n.text().indexOf('\0') >= 0) {
            wrong.add("text");
        }
        if (!wrong.isEmpty()) {
            throw new BusinessError("invalid-request", 400, Map.of("fields", wrong));
        }
        permissions.require(account, Relations.SEND_NOTICES, FgaObject.section(n.sectionId()));
        // A scouter of that section with another group active: the section is not in this one.
        NoticeAudiences.Audience to = groups.ofSection(n.sectionId()).orElseThrow(Forbidden::new);
        UUID person = groups.me().map(NoticeAudiences.PersonName::personId).orElse(null);
        db.tx().inGroup(() -> {
            db.jdbc().sql("select pg_advisory_xact_lock(hashtextextended(?, 0))").param("notice/" + n.id())
                    .query((rs, x) -> 1).list();
            Optional<Row> existing = find(n.id());
            if (existing.isPresent()) {
                Row e = existing.get();
                if (!e.senderAccount().equals(account) || !e.section().equals(n.sectionId()) || !e.text().equals(n.text())) {
                    throw new BusinessError("conflict", 409);
                }
                return null; // A retry: nothing is sent again, not even to who joined in between.
            }
            if (to.membersByAccount().isEmpty()) {
                throw new BusinessError("notice-without-recipients", 409);
            }
            insert(n, account, person, to);
            return null;
        });
        return sentViews(List.of(db.tx().inGroup(() -> find(n.id()).orElseThrow()))).get(0);
    }

    private void insert(NewNotice n, UUID account, UUID person, NoticeAudiences.Audience to) {
        UUID tenant = CurrentContext.tenantRequired();
        int inserted = db.jdbc().sql("""
                insert into notice (id, tenant_id, section_id, text, sender_account_id, sender_person_id, sent_at, families,
                  recipients, members_not_reached)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                .params(n.id(), tenant, n.sectionId(), n.text(), account, person, Timestamp.from(clock.instant()), to.families(),
                        to.membersByAccount().size(), to.membersNotReached()).update();
        if (inserted == 0) {
            throw new BusinessError("conflict", 409); // The id exists in another group.
        }
        new JdbcTemplate(db.dataSource()).batchUpdate(
                "insert into notice_recipient (tenant_id, notice_id, account_id, member_ids) values (?, ?, ?, ?)",
                to.membersByAccount().entrySet().stream().map(e -> new Object[] {tenant, n.id(), e.getKey(),
                        e.getValue().toArray(UUID[]::new)}).toList());
        notifications.enqueue(new NotificationsJdbc.Request(Template.NOTICE, "notice/" + n.id(), n.id(), n.sectionId(),
                to.membersByAccount()));
        outbox.publish(Event.of("activities.notice-sent.v1",
                Map.of("noticeId", n.id().toString(), "sectionId", n.sectionId().toString())));
    }

    @Override
    public SentPage sentBefore(UUID before) {
        UUID[] sections = sectionsWith(account(), Relations.VIEW_NOTICES).keySet().toArray(UUID[]::new);
        return db.tx().readOnly(() -> {
            requireExists(before);
            List<Row> page = db.jdbc().sql("select " + FIELDS + """
                     from notice n where n.section_id = any(?) and n.deleted_at is null
                      and (?::uuid is null or (n.sent_at, n.id) < (select b.sent_at, b.id from notice b where b.id = ?))
                    order by n.sent_at desc, n.id desc limit ?""")
                    .params(sections, before, before, PAGE + 1).query(NoticesJdbc::row).list();
            boolean more = page.size() > PAGE;
            return new SentPage(sentViews(more ? page.subList(0, PAGE) : page), more);
        });
    }

    @Override
    public Sent sent(UUID id) {
        UUID account = account();
        Row n = db.tx().readOnly(() -> find(id)).orElseThrow(NoticesJdbc::notFound);
        if (!permissions.can(account, Relations.VIEW_NOTICES, FgaObject.section(n.section()))) {
            throw notFound();
        }
        return sentViews(List.of(n)).get(0);
    }

    private List<Sent> sentViews(List<Row> rows) {
        Map<UUID, Progress> progress = db.tx().inGroup(() -> progress(rows.stream().map(Row::id).toList()));
        Map<UUID, Families.Section> sections = groups.sections(rows.stream().map(Row::section).distinct().toList());
        Map<UUID, NoticeAudiences.PersonName> names = groups.people(rows.stream().map(Row::senderPerson)
                .filter(Objects::nonNull).distinct().toList());
        return rows.stream().map(n -> {
            Progress p = progress.getOrDefault(n.id(), Progress.NONE);
            Section s = section(sections.get(n.section()));
            return new Sent(n.id(), s, n.text(), sender(names.get(n.senderPerson())), n.sentAt(),
                    new Audience(s, n.families(), n.recipients(), n.membersNotReached()), p.delivered(), p.undelivered(),
                    p.inProgress(), p.read());
        }).toList();
    }

    private Map<UUID, Progress> progress(Collection<UUID> notices) {
        Map<UUID, Progress> r = new HashMap<>();
        db.jdbc().sql("""
                with reached as (
                  select n.reference_id, n.account_id, bool_or(d.status = 'sent') as sent, bool_or(d.status = 'pending') as pending
                  from notification n join notification_delivery d on d.notification_id = n.id
                  where n.kind = 'notice' and n.reference_id = any(?) group by n.reference_id, n.account_id)
                select r.notice_id, coalesce(max(x.delivered), count(*) filter (where a.sent)),
                       coalesce(max(x.undelivered), count(*) filter (where not a.sent and not a.pending)),
                       count(*) filter (where not a.sent and a.pending), count(r.read_at)
                from notice_recipient r join notice x on x.id = r.notice_id left join reached a on a.reference_id = r.notice_id and a.account_id = r.account_id
                where r.notice_id = any(?) group by r.notice_id""")
                .params(notices.toArray(UUID[]::new), notices.toArray(UUID[]::new))
                .query((rs, n) -> r.put(rs.getObject(1, UUID.class), new Progress(rs.getInt(2), rs.getInt(3), rs.getInt(4), rs.getInt(5))))
                .list();
        return r;
    }

    // --- Rows -------------------------------------------------------------------------------------------------

    private Optional<Row> find(UUID id) {
        return db.jdbc().sql("select " + FIELDS + " from notice n where n.id = ? and n.deleted_at is null").param(id)
                .query(NoticesJdbc::row).optional();
    }

    private void requireExists(UUID before) {
        if (before != null && find(before).isEmpty()) {
            throw notFound();
        }
    }

    private static Row row(ResultSet rs, int n) throws SQLException {
        return new Row(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), rs.getObject(4, UUID.class),
                rs.getObject(5, UUID.class), rs.getTimestamp(6).toInstant(), rs.getInt(7), rs.getInt(8), rs.getInt(9));
    }

    private static Receipt receipt(ResultSet rs, int n) throws SQLException {
        return new Receipt(row(rs, n), List.of((UUID[]) rs.getArray(10).getArray()), rs.getBoolean(11));
    }

    private static Audience audience(NoticeAudiences.Audience a) {
        return new Audience(section(a.section()), a.families(), a.membersByAccount().size(), a.membersNotReached());
    }

    private static Section section(Families.Section s) {
        return new Section(s.id(), s.name(), s.type());
    }

    private static Sender sender(NoticeAudiences.PersonName p) {
        return p == null ? null : new Sender(p.name(), p.surnames());
    }
}
