package app.mikraal.activities.internal;

import static app.mikraal.activities.api.ActivitySignups.ACCEPTED;
import static app.mikraal.activities.api.ActivitySignups.AUTHORIZATION_PENDING;
import static app.mikraal.activities.api.ActivitySignups.PLACE_OFFERED;

import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.ActivitySignups;
import app.mikraal.platform.db.ModuleDb;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Package 12. Reads of the signups and what each one lacks. Always inside a transaction with the group set (RLS). Changing
 * them is {@link SignupBook}'s.
 */
class SignupData {

    record Row(UUID id, UUID activityId, UUID memberId, String status, String origin, UUID signatureId, Integer authorizationVersion,
               Instant offeredUntil, Instant createdAt, Instant updatedAt, boolean paymentSettled) {
        boolean live() {
            return ActivitySignupStateMachine.live(status);
        }
    }

    private record Key(UUID activity, UUID member) {
    }

    /** For each member and activity, the live one or, if there is none, the last. */
    static final class Current {
        static final Current NONE = new Current(List.of());

        private final Map<Key, Row> rows = new HashMap<>();

        private Current(List<Row> all) {
            all.forEach(s -> rows.put(new Key(s.activityId(), s.memberId()), s));
        }

        /** Null if they never signed up. */
        Row of(UUID activity, UUID member) {
            return rows.get(new Key(activity, member));
        }

        /** Null unless it is live. */
        Row live(UUID activity, UUID member) {
            Row s = of(activity, member);
            return s != null && s.live() ? s : null;
        }

        /** Which of the members have a live one. */
        Set<UUID> signedUp(UUID activity) {
            return rows.values().stream().filter(s -> s.activityId().equals(activity) && s.live()).map(Row::memberId)
                    .collect(Collectors.toSet());
        }
    }

    /** @param outdated of the accepted ones, those who signed something that changed later */
    record Counts(int accepted, int incomplete, int outdated, int authorizationPending, int offered, int waiting) {
        static final Counts NONE = new Counts(0, 0, 0, 0, 0, 0);

        int taken() {
            return accepted + authorizationPending + offered;
        }

        /** Null if there is no limit. */
        Integer free(Activities.Content c) {
            return c.signUp().places() == null ? null : Math.max(0, c.signUp().places() - taken());
        }

        /** Whether those many can sign up now: whoever waits goes first. */
        boolean room(Activities.Content c, int how) {
            Integer free = free(c);
            return free == null || (waiting == 0 && free >= how);
        }

        /** Those whose signature counts. */
        int signed() {
            return accepted - outdated;
        }

        ActivitySignups.Summary summary(Activities.Content c) {
            return new ActivitySignups.Summary(accepted, incomplete, authorizationPending, authorizationPending + outdated, offered, waiting,
                    free(c));
        }
    }

    private static final String COLUMNS = """
            select s.id, s.activity_id, s.member_id, s.status, s.origin, s.signature_id, s.authorization_version, s.offered_until, s.created_at,
              s.updated_at, s.payment_settled_at\s""";
    private static final String FIELDS = COLUMNS + "from activity_signup s ";
    static final String LIVE = "('accepted', 'waiting', 'place-offered', 'authorization-pending')";

    private final ModuleDb db;
    private final Clock clock;

    SignupData(ModuleDb db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    // --- What each one lacks -----------------------------------------------------------------------------------

    /** Whether it is signed, or null if there is nothing to sign. */
    static String authorization(Row s, ActivityData.Row a) {
        return switch (s.status()) {
            case ACCEPTED -> s.authorizationVersion() >= a.text().lowestValid() ? ActivitySignups.SIGNED : ActivitySignups.TO_SIGN_AGAIN;
            case PLACE_OFFERED, AUTHORIZATION_PENDING -> ActivitySignups.TO_SIGN;
            default -> null;
        };
    }

    /** The same rule as {@link #counts}. With a price, not until the treasury module (package 13) says it is paid. */
    static boolean complete(Row s, ActivityData.Row a) {
        return ActivitySignups.SIGNED.equals(authorization(s, a)) && (a.content().signUp().priceCents() == 0 || s.paymentSettled());
    }

    /** What the kraal signed up on the spot can still be answered while the activity lasts; the rest, until it starts. */
    static boolean inTime(Row s, ActivityData.Row a, ZoneId zone, Instant now) {
        return AUTHORIZATION_PENDING.equals(s.status()) ? !ActivityTimes.finished(a.content().dates(), zone, now)
                : !ActivityTimes.started(a.content().dates(), zone, now);
    }

    /** Whether only the family's signature is missing, and there is still time. A place that is offered is something else. */
    static boolean toSign(Row s, ActivityData.Row a, ZoneId zone, Instant now) {
        return (AUTHORIZATION_PENDING.equals(s.status()) || ActivitySignups.TO_SIGN_AGAIN.equals(authorization(s, a))) && inTime(s, a, zone, now);
    }

    ActivitySignups.Signup view(Row s, ActivityData.Row a, ZoneId zone, boolean canSign) {
        return new ActivitySignups.Signup(s.id(), s.activityId(), s.memberId(), s.status(), authorization(s, a), s.offeredUntil(),
                complete(s, a), canSign && s.live() && inTime(s, a, zone, clock.instant()));
    }

    // --- Reading -----------------------------------------------------------------------------------------------

    Optional<Row> find(UUID id) {
        return db.jdbc().sql(FIELDS + "where s.id = ?").param(id).query(SignupData::row).optional();
    }

    Current current(Collection<UUID> activities, Collection<UUID> members) {
        return activities.isEmpty() || members.isEmpty() ? Current.NONE
                : new Current(db.jdbc().sql(latest("s.activity_id = any(?) and s.member_id = any(?)"))
                        .params(activities.toArray(UUID[]::new), members.toArray(UUID[]::new)).query(SignupData::row).list());
    }

    /** The current one of everyone in an activity. */
    List<Row> ofActivity(UUID activity) {
        return db.jdbc().sql(latest("s.activity_id = ?")).param(activity).query(SignupData::row).list();
    }

    private static String latest(String which) {
        return FIELDS.replaceFirst("select", "select distinct on (s.activity_id, s.member_id)") + "where " + which
                + " order by s.activity_id, s.member_id, (s.status in " + LIVE + ") desc, s.created_at desc, s.updated_at desc, s.id";
    }

    Counts counts(UUID activity) {
        return counts(List.of(activity)).getOrDefault(activity, Counts.NONE);
    }

    Map<UUID, Counts> counts(Collection<UUID> activities) {
        Map<UUID, Counts> r = new HashMap<>();
        db.jdbc().sql("""
                select a.id, count(*) filter (where s.status = 'accepted') accepted,
                  count(*) filter (where s.status = 'accepted' and (s.authorization_version < a.authorization_min_version
                    or (a.price_cents > 0 and s.payment_settled_at is null))) incomplete,
                  count(*) filter (where s.status = 'accepted' and s.authorization_version < a.authorization_min_version) outdated,
                  count(*) filter (where s.status = 'authorization-pending') pending, count(*) filter (where s.status = 'place-offered') offered,
                  count(*) filter (where s.status = 'waiting') waiting
                from activity a join activity_signup s on s.activity_id = a.id
                where a.id = any(?) group by a.id""").param(activities.toArray(UUID[]::new))
                .query(rs -> {
                    r.put(rs.getObject("id", UUID.class), new Counts(rs.getInt("accepted"), rs.getInt("incomplete"), rs.getInt("outdated"),
                            rs.getInt("pending"), rs.getInt("offered"), rs.getInt("waiting")));
                });
        return r;
    }

    /** Those that are not over, of everyone. */
    List<Row> live(UUID activity) {
        return db.jdbc().sql(FIELDS + "where s.activity_id = ? and s.status in " + LIVE + " order by s.id").param(activity)
                .query(SignupData::row).list();
    }

    /** The first who asked for a place. */
    List<Row> waiting(UUID activity, int how) {
        return db.jdbc().sql(FIELDS + "where s.activity_id = ? and s.status = 'waiting' order by s.created_at, s.id limit ?").params(activity, how)
                .query(SignupData::row).list();
    }

    /** The places nobody accepted in time. */
    List<Row> lateOffers(UUID activity) {
        return db.jdbc().sql(FIELDS + "where s.activity_id = ? and s.status = 'place-offered' and s.offered_until <= ? order by s.id")
                .params(activity, Timestamp.from(clock.instant())).query(SignupData::row).list();
    }

    /** The activities of the group with some offer that is over. */
    List<UUID> withLateOffers() {
        return db.jdbc().sql("select distinct activity_id from activity_signup where status = 'place-offered' and offered_until <= ?")
                .param(Timestamp.from(clock.instant())).query(UUID.class).list();
    }

    /** Of published activities that end that day or later: what waits for a family's signature. */
    private static final String TO_ANSWER = """
            from activity_signup s join activity a on a.id = s.activity_id and a.status = 'published' and a.deleted_at is null and a.end_date >= ?
            where (s.status in ('place-offered', 'authorization-pending')
              or (s.status = 'accepted' and s.authorization_version < a.authorization_min_version))\s""";

    boolean anyToAnswer(LocalDate from) {
        return db.jdbc().sql("select exists (select 1 " + TO_ANSWER + ")").param(from).query(Boolean.class).single();
    }

    List<Row> toAnswer(Collection<UUID> members, LocalDate from) {
        return db.jdbc().sql(COLUMNS + TO_ANSWER + "and s.member_id = any(?) order by s.id").params(from, members.toArray(UUID[]::new))
                .query(SignupData::row).list();
    }

    /** In the order they are to be locked. */
    List<UUID> activitiesOf(UUID member) {
        return db.jdbc().sql("select distinct activity_id from activity_signup where member_id = ? and status in " + LIVE + " order by activity_id")
                .param(member).query(UUID.class).list();
    }

    private static Row row(ResultSet rs, int n) throws SQLException {
        Timestamp until = rs.getTimestamp("offered_until");
        return new Row(rs.getObject("id", UUID.class), rs.getObject("activity_id", UUID.class), rs.getObject("member_id", UUID.class),
                rs.getString("status"), rs.getString("origin"), rs.getObject("signature_id", UUID.class),
                (Integer) rs.getObject("authorization_version"), until == null ? null : until.toInstant(),
                rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("updated_at").toInstant(),
                rs.getTimestamp("payment_settled_at") != null);
    }
}
