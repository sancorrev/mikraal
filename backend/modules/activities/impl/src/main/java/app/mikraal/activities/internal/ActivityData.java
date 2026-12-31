package app.mikraal.activities.internal;

import app.mikraal.activities.api.Activities;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;

/** Package 12. Reads and writes of activities, always inside a transaction with the group set (RLS). */
class ActivityData {

    /** @param text the version of its authorization the families read, or null if it has none yet */
    record Row(UUID id, long version, String status, Activities.Content content, Text text, UUID author, Instant publishedAt,
               Instant cancelledAt) {
        boolean isFor(UUID section) {
            return section != null && (content.allSections() || content.sectionIds().contains(section));
        }
    }

    /** @param lowestValid whoever signed an earlier version has to sign again */
    record Text(UUID id, int version, int lowestValid) {
    }

    private static final String FIELDS = """
            select a.id, a.version, a.status, a.type, a.title, a.description, a.what_to_bring, a.all_sections, a.section_ids, a.start_date,
              a.start_time, a.end_date, a.end_time, a.place, a.signups, a.signup_until, a.price_cents,
              a.instalment_dates, a.instalment_cents, a.places, a.waitlist, a.offer_hours,
              a.authorization_details, a.authorization_text_id, a.authorization_version, a.authorization_min_version, a.author_person_id,
              a.published_at, a.cancelled_at
            from activity a where a.deleted_at is null\s""";
    /**
     * What reaches a family: what is for the sections of its members (with none, not even what is for the whole group), and
     * what one of them is signed up for.
     */
    private static final String VISIBLE = FIELDS + """
            and a.published_at is not null and a.type <> 'council' and (exists (select 1 from (select ?::uuid[]) m (sections)
              where cardinality(m.sections) > 0 and (a.all_sections or a.section_ids && m.sections))
              or exists (select 1 from activity_signup s where s.activity_id = a.id and s.member_id = any(?) and s.status in\s"""
            + SignupData.LIVE + ")) ";
    private static final String DAYS = "and a.start_date <= ? and a.end_date >= ? ";
    private static final String ORDER = "order by a.start_date, a.start_time nulls first, a.end_date, a.id";

    private final ModuleDb db;

    ActivityData(ModuleDb db) {
        this.db = db;
    }

    Optional<Row> find(UUID id, boolean lock) {
        return db.jdbc().sql(FIELDS + "and a.id = ?" + (lock ? " for update" : "")).param(id).query(ActivityData::row).optional();
    }

    Optional<Row> visible(UUID id, ActivityFollowers.Follower f) {
        return db.jdbc().sql(VISIBLE + "and a.id = ?").params(f.sections(), f.memberIds(), id).query(ActivityData::row).optional();
    }

    List<Row> visible(LocalDate from, LocalDate to, ActivityFollowers.Follower f) {
        return db.jdbc().sql(VISIBLE + DAYS + ORDER).params(f.sections(), f.memberIds(), to, from).query(ActivityData::row).list();
    }

    /** What a person of the kraal sees: what they manage, also as a draft, and what is published for theirs. */
    List<Row> ofKraal(LocalDate from, LocalDate to, String status, ActivityWorkers.Worker w) {
        return db.jdbc().sql(FIELDS + DAYS + """
                and (?::text is null or a.status = ?)
                and ((a.published_at is not null and (? or a.all_sections or a.section_ids && ?::uuid[]))
                  or ((? or (not a.all_sections and a.section_ids <@ ?::uuid[]))
                    and (a.published_at is not null or a.status = 'draft' or ?::text = 'cancelled')))\s""" + ORDER)
                .params(to, from, status, status, w.seesEverything(), w.seen().toArray(UUID[]::new), w.managesEverything(),
                        w.managed().keySet().toArray(UUID[]::new), status)
                .query(ActivityData::row).list();
    }

    /** False if that id is already taken, in this group or in another. */
    boolean insert(UUID id, Activities.Content c, UUID account, UUID person, Instant now) {
        Activities.Conditions s = c.signUp();
        return db.jdbc().sql("""
                insert into activity (id, tenant_id, type, status, title, description, what_to_bring, all_sections, section_ids, start_date,
                  start_time, end_date, end_time, place, signups, signup_until, price_cents, instalment_dates, instalment_cents,
                  places, waitlist, offer_hours, authorization_details, author_account_id, author_person_id, created_at, updated_at)
                values (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing""")
                .params(id, CurrentContext.tenantRequired(), c.type(), c.title(), c.description(), c.whatToBring(), c.allSections(),
                        c.sectionIds().toArray(UUID[]::new), c.dates().startDate(), c.dates().startTime(), c.dates().endDate(),
                        c.dates().endTime(), c.place(), s != null, s == null ? null : s.until(), s == null ? null : s.priceCents(),
                        instalmentDates(s), instalmentCents(s), s == null ? null : s.places(), s == null ? null : s.waitlist(), s == null ? null : s.offerHours(),
                        s == null ? null : s.authorizationDetails(), account, person, Timestamp.from(now), Timestamp.from(now))
                .update() > 0;
    }

    void update(UUID id, Activities.Content c, Text text, Instant now) {
        Activities.Conditions s = c.signUp();
        db.jdbc().sql("""
                update activity set type = ?, title = ?, description = ?, what_to_bring = ?, all_sections = ?, section_ids = ?, start_date = ?,
                  start_time = ?, end_date = ?, end_time = ?, place = ?, signups = ?, signup_until = ?, price_cents = ?,
                  instalment_dates = ?, instalment_cents = ?, places = ?,
                  waitlist = ?, offer_hours = ?, authorization_details = ?, authorization_text_id = ?, authorization_version = ?,
                  authorization_min_version = ?, updated_at = ?, version = version + 1 where id = ?""")
                .params(c.type(), c.title(), c.description(), c.whatToBring(), c.allSections(), c.sectionIds().toArray(UUID[]::new),
                        c.dates().startDate(), c.dates().startTime(), c.dates().endDate(), c.dates().endTime(), c.place(), s != null,
                        s == null ? null : s.until(), s == null ? null : s.priceCents(), instalmentDates(s), instalmentCents(s), s == null ? null : s.places(),
                        s == null ? null : s.waitlist(), s == null ? null : s.offerHours(), s == null ? null : s.authorizationDetails(),
                        text == null ? null : text.id(), text == null ? null : text.version(), text == null ? null : text.lowestValid(),
                        Timestamp.from(now), id).update();
    }

    private static java.sql.Date[] instalmentDates(Activities.Conditions s) {
        return s == null ? new java.sql.Date[0] : s.instalments().stream().map(i -> java.sql.Date.valueOf(i.dueDate())).toArray(java.sql.Date[]::new);
    }

    private static Integer[] instalmentCents(Activities.Conditions s) {
        return s == null ? new Integer[0] : s.instalments().stream().map(Activities.Instalment::amountCents).toArray(Integer[]::new);
    }

    private static List<Activities.Instalment> instalments(ResultSet rs) throws SQLException {
        java.sql.Date[] days = (java.sql.Date[]) rs.getArray("instalment_dates").getArray();
        Integer[] cents = (Integer[]) rs.getArray("instalment_cents").getArray();
        return IntStream.range(0, days.length).mapToObj(i -> new Activities.Instalment(days[i].toLocalDate(), cents[i])).toList();
    }

    void publish(UUID id, Text text, Instant now) {
        db.jdbc().sql("""
                update activity set status = 'published', published_at = ?, updated_at = ?, version = version + 1, authorization_text_id = ?,
                  authorization_version = ?, authorization_min_version = ? where id = ?""")
                .params(Timestamp.from(now), Timestamp.from(now), text == null ? null : text.id(), text == null ? null : text.version(),
                        text == null ? null : text.lowestValid(), id).update();
    }

    void cancel(UUID id, Instant now) {
        db.jdbc().sql("update activity set status = 'cancelled', cancelled_at = ?, updated_at = ?, version = version + 1 where id = ?")
                .params(Timestamp.from(now), Timestamp.from(now), id).update();
    }

    private static Row row(ResultSet rs, int n) throws SQLException {
        Activities.Conditions signUp = !rs.getBoolean("signups") ? null
                : new Activities.Conditions(rs.getObject("signup_until", LocalDate.class), rs.getInt("price_cents"), instalments(rs),
                        (Integer) rs.getObject("places"), rs.getString("waitlist"), rs.getInt("offer_hours"),
                        rs.getString("authorization_details"));
        UUID text = rs.getObject("authorization_text_id", UUID.class);
        return new Row(rs.getObject("id", UUID.class), rs.getLong("version"), rs.getString("status"),
                new Activities.Content(rs.getString("type"), rs.getString("title"), rs.getString("description"), rs.getString("what_to_bring"),
                        rs.getBoolean("all_sections"), List.of((UUID[]) rs.getArray("section_ids").getArray()),
                        new Activities.Dates(rs.getObject("start_date", LocalDate.class), rs.getObject("start_time", LocalTime.class),
                                rs.getObject("end_date", LocalDate.class), rs.getObject("end_time", LocalTime.class)),
                        rs.getString("place"), signUp),
                text == null ? null : new Text(text, rs.getInt("authorization_version"), rs.getInt("authorization_min_version")),
                rs.getObject("author_person_id", UUID.class), instant(rs, "published_at"), instant(rs, "cancelled_at"));
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toInstant();
    }
}
