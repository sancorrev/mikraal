package app.mikraal.activities.internal;

import app.mikraal.access.api.Forbidden;
import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.ActivityCharges;
import app.mikraal.activities.api.Notices;
import app.mikraal.groups.api.ActivityAuthorizations;
import app.mikraal.groups.api.DocumentReview;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.groups.api.Signatures;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.language.Language;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * Package 12. The group's activities, for the kraal that prepares them and the families that see them.
 *
 * <p>A family sees what is published for the whole group or for a section where, today, it has a member whose activities it
 * follows, and what one of them is signed up for; a council, never. Everything about days goes by the group's clock.
 */
class ActivitiesJdbc implements Activities {

    private static final int MAX_DAYS = 400;
    /** Something changed that is not worth telling. */
    private static final String OTHER = "other";

    private final ModuleDb db;
    private final Outbox outbox;
    private final ActivityData data;
    private final SignupData signups;
    private final SignupBook book;
    private final ActivityNews news;
    private final ActivityFollowers followers;
    private final ActivityWorkers workers;
    private final NoticeAudiences groups;
    private final Groups info;
    private final ActivityAuthorizations authorizations;
    private final Clock clock;

    ActivitiesJdbc(ModuleDb db, Outbox outbox, ActivityData data, SignupData signups, SignupBook book, ActivityNews news,
                   ActivityFollowers followers, ActivityWorkers workers, NoticeAudiences groups, Groups info,
                   ActivityAuthorizations authorizations, Clock clock) {
        this.db = db;
        this.outbox = outbox;
        this.data = data;
        this.signups = signups;
        this.book = book;
        this.news = news;
        this.followers = followers;
        this.workers = workers;
        this.groups = groups;
        this.info = info;
        this.authorizations = authorizations;
        this.clock = clock;
    }

    private static BusinessError notFound() {
        return new BusinessError("not-found", 404);
    }

    private ZoneId zone() {
        return info.timeZone(CurrentContext.tenantRequired()).orElseThrow();
    }

    private static void requireRange(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from) || to.isAfter(from.plusDays(MAX_DAYS))) {
            throw ActivityRules.invalid(List.of("from", "to"));
        }
    }

    private Map<UUID, Families.Section> sectionsOf(Collection<ActivityData.Row> rows) {
        return groups.sections(rows.stream().flatMap(a -> a.content().sectionIds().stream()).distinct().toList());
    }

    private static List<Notices.Section> sections(ActivityData.Row a, Map<UUID, Families.Section> all) {
        return all.values().stream().filter(s -> a.content().sectionIds().contains(s.id())).map(ActivitiesJdbc::section).toList();
    }

    private static Notices.Section section(Families.Section s) {
        return new Notices.Section(s.id(), s.name(), s.type());
    }

    private static Notices.Member member(NoticeAudiences.Mine m) {
        return new Notices.Member(m.id(), m.name(), m.isMe());
    }

    private static Notices.Sender sender(NoticeAudiences.PersonName p) {
        return p == null ? null : new Notices.Sender(p.name(), p.surnames());
    }

    // --- Family -----------------------------------------------------------------------------------------------

    @Override
    public Calendar calendar(LocalDate from, LocalDate to, UUID memberId) {
        requireRange(from, to);
        ActivityFollowers.Follower all = followers.me();
        ActivityFollowers.Follower follower = memberId == null ? all : all.only(memberId).orElseThrow(ActivitiesJdbc::notFound);
        ZoneId zone = zone();
        return db.tx().readOnly(() -> {
            List<ActivityData.Row> rows = data.visible(from, to, follower);
            Map<UUID, Families.Section> sections = sectionsOf(rows);
            SignupData.Current current = signups.current(rows.stream().map(ActivityData.Row::id).toList(), List.of(all.memberIds()));
            return new Calendar(zone, rows.stream().map(a -> brief(a, sections, all, current, zone)).toList());
        });
    }

    private CalendarActivity brief(ActivityData.Row a, Map<UUID, Families.Section> sections, ActivityFollowers.Follower follower,
                                   SignupData.Current current, ZoneId zone) {
        Content c = a.content();
        CalendarSignUp signUp = c.signUp() == null ? null : new CalendarSignUp(closed(a, zone) == null, c.signUp().until());
        return new CalendarActivity(a.id(), a.version(), c.type(), a.status(), c.title(), c.allSections(), sections(a, sections), c.dates(),
                c.place(), signUp, follower.calledTo(a, current.signedUp(a.id())).stream().map(m -> {
                    SignupData.Row s = current.of(a.id(), m.id());
                    return new CalendarMember(member(m), signUp != null && follower.canSign().contains(m.id()), s == null ? null : s.status(),
                            s == null ? null : SignupData.authorization(s, a));
                }).toList());
    }

    /** Why it is no longer time to sign up for one that takes sign-ups; null if it still is. */
    private String closed(ActivityData.Row a, ZoneId zone) {
        return ActivityTimes.closed(a.status(), a.content().dates(), a.content().signUp().until(), zone, clock.instant());
    }

    /** One the family sees, and how its members are signed up. */
    private record Visible(ActivityData.Row a, SignupData.Current current, SignupData.Counts counts, List<UUID> called) {
    }

    private Visible visible(UUID id, ActivityFollowers.Follower follower) {
        return db.tx().readOnly(() -> {
            ActivityData.Row a = data.visible(id, follower).orElseThrow(ActivitiesJdbc::notFound);
            SignupData.Current current = signups.current(List.of(id), List.of(follower.memberIds()));
            return new Visible(a, current, signups.counts(id),
                    follower.calledTo(a, current.signedUp(id)).stream().map(NoticeAudiences.Mine::id).toList());
        });
    }

    @Override
    public Shown view(UUID id) {
        ActivityFollowers.Follower follower = followers.me();
        Visible v = visible(id, follower);
        ActivityData.Row a = v.a();
        Content c = a.content();
        ZoneId zone = zone();
        Map<UUID, List<String>> signers = c.signUp() == null ? Map.of() : authorizations.whoCanSign(v.called());
        NoticeAudiences.PersonName author = a.author() == null ? null : groups.people(List.of(a.author())).get(a.author());
        SignUp signUp = c.signUp() == null ? null : new SignUp(closed(a, zone), c.signUp().until(), c.signUp().priceCents(),
                ActivityCharges.owedFrom(c.signUp().instalments(), LocalDate.ofInstant(clock.instant(), zone)), c.signUp().places(), v.counts().free(c), !v.counts().room(c, 1), c.signUp().waitlist());
        return new Shown(brief(a, sectionsOf(List.of(a)), follower, v.current(), zone), c.description(), c.whatToBring(), zone, sender(author),
                signUp, follower.members().stream().map(m -> called(m, v, zone, follower, signers)).toList());
    }

    private Called called(NoticeAudiences.Mine m, Visible v, ZoneId zone, ActivityFollowers.Follower follower,
                          Map<UUID, List<String>> signers) {
        boolean takesSignups = v.a().content().signUp() != null;
        boolean called = v.called().contains(m.id());
        boolean signs = follower.canSign().contains(m.id());
        String reason = !called ? OTHER_SECTION : takesSignups && !signs ? MISSING_RIGHT : null;
        SignupData.Row s = v.current().of(v.a().id(), m.id());
        return new Called(member(m), called, takesSignups && called && signs, reason, signers.getOrDefault(m.id(), List.of()),
                s == null ? null : signups.view(s, v.a(), zone, signs));
    }

    @Override
    public Authorization authorization(UUID id, UUID memberId, Language language) {
        ActivityFollowers.Follower follower = followers.me();
        Visible v = visible(id, follower);
        ActivityData.Row a = v.a();
        if (a.text() == null || !v.called().contains(memberId)) {
            throw notFound();
        }
        Signatures.Text t = authorizations.text(id, a.text().id(), memberId, language);
        return new Authorization(id, t.versionId(), t.version(), t.language(), t.wording(), t.text(), t.sha256(), t.memberId(),
                t.memberName(), t.memberSurnames(), t.canSign(), t.whoCanSign());
    }

    // --- Kraal ------------------------------------------------------------------------------------------------

    /** Inside the transaction. One they do not see answers like a missing one. */
    private ActivityData.Row seen(ActivityWorkers.Worker w, UUID id, boolean lock) {
        return data.find(id, lock).filter(w::sees).orElseThrow(ActivitiesJdbc::notFound);
    }

    private ActivityData.Row managed(ActivityWorkers.Worker w, UUID id, boolean lock) {
        ActivityData.Row a = seen(w, id, lock);
        if (!w.manages(a)) {
            throw new Forbidden();
        }
        return a;
    }

    /** Nobody prepares one for a section that is not theirs, nor takes theirs to it. */
    private static void requireFor(ActivityWorkers.Worker w, Content c) {
        if (!w.manages(c.allSections(), c.sectionIds())) {
            throw new Forbidden();
        }
    }

    private Content checked(Content content) {
        return ActivityRules.checked(content, sections -> groups.sections(sections).size() == sections.size());
    }

    private static BusinessError changed(long version) {
        return new BusinessError("activity-changed", 409, Map.of("version", version));
    }

    private static BusinessError finished() {
        return new BusinessError("activity-finished", 409);
    }

    @Override
    public Listed list(LocalDate from, LocalDate to, String status) {
        requireRange(from, to);
        ActivityWorkers.Worker w = workers.me();
        ZoneId zone = zone();
        return db.tx().readOnly(() -> new Listed(views(data.ofKraal(from, to, status, w), w, zone),
                new ManagesFor(w.managesEverything(), w.managed().values().stream().map(ActivitiesJdbc::section).toList())));
    }

    private List<Managed> views(List<ActivityData.Row> rows, ActivityWorkers.Worker w, ZoneId zone) {
        Map<UUID, Families.Section> sections = sectionsOf(rows);
        Map<UUID, NoticeAudiences.PersonName> names = groups.people(rows.stream().map(ActivityData.Row::author).filter(Objects::nonNull)
                .distinct().toList());
        Map<UUID, SignupData.Counts> counts = signups.counts(rows.stream().map(ActivityData.Row::id).toList());
        return rows.stream().map(a -> new Managed(a.id(), a.version(), a.status(), a.content(), sections(a, sections), zone,
                sender(a.author() == null ? null : names.get(a.author())), a.publishedAt() == null || a.content().signUp() == null ? null
                        : counts.getOrDefault(a.id(), SignupData.Counts.NONE).summary(a.content()),
                a.publishedAt(), a.cancelledAt(), w.manages(a))).toList();
    }

    private Managed view(UUID id, ActivityWorkers.Worker w, ZoneId zone) {
        return views(List.of(seen(w, id, false)), w, zone).get(0);
    }

    @Override
    public Managed detail(UUID id) {
        ActivityWorkers.Worker w = workers.me();
        ZoneId zone = zone();
        return db.tx().readOnly(() -> view(id, w, zone));
    }

    @Override
    public Managed create(UUID id, Content content) {
        ActivityWorkers.Worker w = workers.me();
        if (id == null) {
            throw ActivityRules.invalid(List.of("id"));
        }
        Content c = checked(content);
        requireFor(w, c);
        ZoneId zone = zone();
        UUID person = groups.me().map(NoticeAudiences.PersonName::personId).orElse(null);
        return db.tx().inGroup(() -> {
            db.jdbc().sql("select pg_advisory_xact_lock(hashtextextended(?, 0))").param("activity/" + id).query((rs, n) -> 1).list();
            ActivityData.Row existing = data.find(id, false).orElse(null);
            if (existing != null) {
                if (!existing.content().equals(c)) {
                    throw new BusinessError("conflict", 409);
                }
                return view(id, w, zone);
            }
            List<String> late = ActivityRules.late(c, zone, clock.instant());
            if (!late.isEmpty()) {
                throw ActivityRules.invalid(late);
            }
            if (!data.insert(id, c, w.account(), person, clock.instant())) {
                throw new BusinessError("conflict", 409); // The id exists in another group.
            }
            return view(id, w, zone);
        });
    }

    @Override
    public Managed edit(UUID id, long version, Content content) {
        ActivityWorkers.Worker w = workers.me();
        Content c = checked(content);
        ZoneId zone = zone();
        return db.tx().inGroup(() -> {
            ActivityData.Row a = managed(w, id, true);
            requireFor(w, c);
            boolean published = PUBLISHED.equals(a.status());
            if (CANCELLED.equals(a.status())) {
                throw ActivityStateMachine.cancelled();
            }
            if (published && ActivityTimes.finished(a.content().dates(), zone, clock.instant())) {
                throw finished();
            }
            if (a.version() != version) {
                throw changed(a.version());
            }
            if (a.content().equals(c)) {
                return view(id, w, zone);
            }
            List<String> fixed = published ? ActivityRules.fixed(a.content(), c) : List.of();
            if (!fixed.isEmpty()) {
                throw new BusinessError("activity-field-fixed", 409, Map.of("fields", fixed));
            }
            requireInTime(a.content(), c, zone);
            requireRoom(id, c);
            ActivityData.Text text = published ? authorization(a, c) : null;
            data.update(id, c, text, clock.instant());
            if (published) {
                List<String> changes = changes(a, c, text);
                publishChange(a, c, changes);
                ActivityData.Row after = data.find(id, false).orElseThrow();
                tellChange(a, after, changes);
                book.fill(after, zone);
            }
            return view(id, w, zone);
        });
    }

    /** Nobody loses the place they have. */
    private void requireRoom(UUID id, Content after) {
        Integer places = after.signUp() == null ? null : after.signUp().places();
        int taken = places == null ? 0 : signups.counts(id).taken();
        if (taken > 0 && places < taken) {
            throw new BusinessError("activity-places-taken", 409, Map.of("taken", taken));
        }
    }

    private void publishChange(ActivityData.Row before, Content after, List<String> changes) {
        Map<String, Object> d = new HashMap<>(Map.of("activityId", before.id().toString(), "version", before.version() + 1, "changes", changes));
        if (changes.contains("price")) {
            d.put("priceCents", after.signUp().priceCents());
        }
        outbox.publish(Event.of("activities.activity-changed.v1", d));
    }

    /** A typo, or what to bring, is not worth a notification: whoever opens the activity reads it. */
    private void tellChange(ActivityData.Row before, ActivityData.Row after, List<String> changes) {
        if (before.content().signUp() == null && after.content().signUp() != null) {
            news.published(after); // There is something to answer from now on.
        } else if (!changes.equals(List.of(OTHER))) {
            news.changed(after, signedUp(after.id()));
        }
    }

    private List<UUID> signedUp(UUID id) {
        return signups.live(id).stream().map(SignupData.Row::memberId).toList();
    }

    /** What did not change is not in the way, even if its day is already past. */
    private void requireInTime(Content before, Content after, ZoneId zone) {
        List<String> late = new ArrayList<>(ActivityRules.late(after, zone, clock.instant()));
        boolean startsTakingSignups = before.signUp() == null && after.signUp() != null;
        if (before.dates().equals(after.dates()) && !startsTakingSignups) {
            late.removeAll(List.of("startDate", "endDate"));
        }
        if (before.signUp() != null && after.signUp() != null && Objects.equals(before.signUp().until(), after.signUp().until())) {
            late.remove("until");
        }
        if (before.signUp() != null && after.signUp() != null && days(before).containsAll(days(after).stream()
                .filter(d -> d.isBefore(LocalDate.ofInstant(clock.instant(), zone))).toList())) {
            late.remove("instalments");
        }
        if (!late.isEmpty()) {
            throw ActivityRules.invalid(late);
        }
    }

    private static List<LocalDate> days(Content c) {
        return c.signUp().instalments().stream().map(Instalment::dueDate).toList();
    }

    /** The authorization of a published activity: a new version if its text changes, to be signed again if what it authorizes does. */
    private ActivityData.Text authorization(ActivityData.Row a, Content after) {
        if (after.signUp() == null) {
            return null;
        }
        ActivityRules.Authorized now = ActivityRules.Authorized.of(after);
        if (a.text() == null) {
            return text(authorizations.publish(a.id(), terms(now), false));
        }
        ActivityRules.Authorized before = ActivityRules.Authorized.of(a.content());
        return now.equals(before) ? a.text() : text(authorizations.publish(a.id(), terms(now), !ActivityRules.sameAuthorized(before, now)));
    }

    static ActivityData.Text text(ActivityAuthorizations.Version v) {
        return new ActivityData.Text(v.id(), v.number(), v.lowestValid());
    }

    static ActivityAuthorizations.Terms terms(ActivityRules.Authorized a) {
        return new ActivityAuthorizations.Terms(a.title(), a.dates().startDate(), a.dates().startTime(), a.dates().endDate(),
                a.dates().endTime(), a.place(), a.details());
    }

    private static List<String> changes(ActivityData.Row a, Content after, ActivityData.Text text) {
        Content before = a.content();
        List<String> r = new ArrayList<>();
        if (!before.dates().equals(after.dates())) {
            r.add("dates");
        }
        if (!Objects.equals(before.place(), after.place())) {
            r.add("place");
        }
        if (before.signUp() != null && !(before.signUp().priceCents().equals(after.signUp().priceCents())
                && before.signUp().instalments().equals(after.signUp().instalments()))) {
            r.add("price");
        }
        if (a.text() != null && text.lowestValid() > a.text().lowestValid()) {
            r.add("authorization");
        }
        return r.isEmpty() ? List.of(OTHER) : r;
    }

    @Override
    public Managed publish(UUID id, long version) {
        ActivityWorkers.Worker w = workers.me();
        ZoneId zone = zone();
        return db.tx().inGroup(() -> {
            ActivityData.Row a = managed(w, id, true);
            // A retry, whatever version it carries.
            if (PUBLISHED.equals(a.status())) {
                return view(id, w, zone);
            }
            ActivityStateMachine.check(a.status(), PUBLISHED);
            if (a.version() != version) {
                throw changed(a.version());
            }
            Content c = a.content();
            List<String> late = ActivityRules.late(c, zone, clock.instant());
            if (!late.isEmpty()) {
                throw ActivityRules.invalid(late);
            }
            data.publish(id, c.signUp() == null ? null : text(authorizations.publish(id, terms(ActivityRules.Authorized.of(c)), false)), clock.instant());
            outbox.publish(Event.of("activities.activity-published.v1", Map.of("activityId", id.toString(), "type", c.type(),
                    "allSections", c.allSections(), "sectionIds", c.sectionIds().stream().map(UUID::toString).toList(),
                    "takesSignups", c.signUp() != null)));
            news.published(a);
            return view(id, w, zone);
        });
    }

    @Override
    public Managed cancel(UUID id) {
        ActivityWorkers.Worker w = workers.me();
        ZoneId zone = zone();
        return db.tx().inGroup(() -> {
            ActivityData.Row a = managed(w, id, true);
            if (CANCELLED.equals(a.status())) {
                return view(id, w, zone);
            }
            ActivityStateMachine.check(a.status(), CANCELLED);
            boolean published = PUBLISHED.equals(a.status());
            if (published && ActivityTimes.finished(a.content().dates(), zone, clock.instant())) {
                throw finished();
            }
            data.cancel(id, clock.instant());
            if (published) {
                outbox.publish(Event.of("activities.activity-cancelled.v1", Map.of("activityId", id.toString())));
                news.cancelled(a, signedUp(id));
                book.endAll(a, SignupBook.Actor.kraal(w.account()));
            }
            return view(id, w, zone);
        });
    }

    @Override
    public List<Wordings> wordings(UUID id) {
        ActivityWorkers.Worker w = workers.me();
        ActivityData.Row a = db.tx().readOnly(() -> seen(w, id, false));
        if (a.content().signUp() == null) {
            throw notFound();
        }
        return wordings(a.text() == null ? authorizations.preview(terms(ActivityRules.Authorized.of(a.content())))
                : authorizations.wordings(a.text().id()));
    }

    private static List<Wordings> wordings(List<DocumentReview.Wordings> texts) {
        return texts.stream().map(t -> new Wordings(t.language(), t.guardian(), t.adult(), t.onBehalf())).toList();
    }

    @Override
    public Preview preview(Unsaved u) {
        ActivityWorkers.Worker w = workers.me();
        if (u.activityId() == null && !w.managesAny()) {
            throw new Forbidden();
        }
        ActivityRules.Authorized now = ActivityRules.checked(new ActivityRules.Authorized(u.title(), u.dates(), u.place(), u.authorizationDetails()));
        int signatures = u.activityId() == null ? 0 : db.tx().readOnly(() -> {
            ActivityData.Row a = managed(w, u.activityId(), false);
            return a.text() == null || ActivityRules.sameAuthorized(ActivityRules.Authorized.of(a.content()), now) ? 0
                    : signups.counts(a.id()).signed();
        });
        return new Preview(wordings(authorizations.preview(terms(now))), signatures);
    }
}
