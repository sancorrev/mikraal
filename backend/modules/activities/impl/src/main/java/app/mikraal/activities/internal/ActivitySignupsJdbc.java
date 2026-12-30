package app.mikraal.activities.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Forbidden;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.ActivitySignups;
import app.mikraal.activities.api.Notices;
import app.mikraal.groups.api.ActivityAuthorizations;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.HealthRecords;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.groups.api.Signatures;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Package 12. Signing up for an activity, from the family and from the kraal.
 *
 * <p>Rights and names are asked before opening the transaction; inside, the activity's row is locked, so whoever asks for the
 * last place at the same time as another finds it taken. The signature is made by the groups module with the row locked and
 * before writing the signup down: if it fails, nobody is signed up. If something failed afterwards, a retry with the same id
 * finds the signature already made.
 */
class ActivitySignupsJdbc implements ActivitySignups {

    private static final int MAX_ITEMS = 10;

    private final ModuleDb db;
    private final ActivityData data;
    private final SignupData signups;
    private final SignupBook book;
    private final ActivityFollowers followers;
    private final ActivityWorkers workers;
    private final Permissions permissions;
    private final NoticeAudiences groups;
    private final Groups info;
    private final HealthRecords health;
    private final ActivityAuthorizations authorizations;
    private final Clock clock;

    ActivitySignupsJdbc(ModuleDb db, ActivityData data, SignupData signups, SignupBook book, ActivityFollowers followers, ActivityWorkers workers,
                        Permissions permissions, NoticeAudiences groups, Groups info, HealthRecords health,
                        ActivityAuthorizations authorizations, Clock clock) {
        this.db = db;
        this.data = data;
        this.signups = signups;
        this.book = book;
        this.followers = followers;
        this.workers = workers;
        this.permissions = permissions;
        this.groups = groups;
        this.info = info;
        this.health = health;
        this.authorizations = authorizations;
        this.clock = clock;
    }

    private static BusinessError notFound() {
        return new BusinessError("not-found", 404);
    }

    private static BusinessError closed(String reason) {
        return Activities.CLOSED_CANCELLED.equals(reason) ? ActivityStateMachine.cancelled()
                : new BusinessError("activity-signup-closed", 409, Map.of("reason", reason));
    }

    private static BusinessError alreadySignedUp(UUID member) {
        return new BusinessError("already-signed-up", 409, Map.of("memberId", member));
    }

    private static BusinessError conflict() {
        return new BusinessError("conflict", 409);
    }

    private ZoneId zone() {
        return info.timeZone(CurrentContext.tenantRequired()).orElseThrow();
    }

    /** With its row locked. Whoever takes a place or leaves it waits here for its turn. */
    private ActivityData.Row lock(UUID id) {
        return data.find(id, true).orElseThrow(ActivitySignupsJdbc::notFound);
    }

    // --- Family -----------------------------------------------------------------------------------------------

    @Override
    public List<Signup> signUp(UUID activityId, Shown shown, List<Item> items) {
        requireItems(items);
        ActivityFollowers.Follower me = followers.me();
        ZoneId zone = zone();
        return db.tx().inGroup(() -> {
            ActivityData.Row a = forFamily(activityId, me, items);
            List<Item> fresh = fresh(a, items);
            if (!fresh.isEmpty()) {
                requireOpen(a, zone, fresh);
                SignupData.Counts counts = signups.counts(a.id());
                if (!counts.room(a.content(), fresh.size())) {
                    throw full(counts, a, true);
                }
                int version = sign(a, shown, fresh);
                fresh.forEach(i -> add(a, i, ACCEPTED, SignupBook.Actor.family(me.account()), version));
            }
            return items.stream().map(i -> view(i.id(), a, zone, me)).toList();
        });
    }

    @Override
    public Signup joinWaitlist(UUID activityId, Item item) {
        requireItems(item == null ? null : List.of(item));
        ActivityFollowers.Follower me = followers.me();
        ZoneId zone = zone();
        return db.tx().inGroup(() -> {
            ActivityData.Row a = forFamily(activityId, me, List.of(item));
            if (!fresh(a, List.of(item)).isEmpty()) {
                requireOpen(a, zone, List.of(item));
                if (signups.counts(a.id()).room(a.content(), 1)) {
                    throw new BusinessError("activity-not-full", 409);
                }
                add(a, item, WAITING, SignupBook.Actor.family(me.account()), null);
            }
            return view(item.id(), a, zone, me);
        });
    }

    @Override
    public Signup authorize(UUID signupId, UUID signatureId, Shown shown) {
        if (signatureId == null) {
            throw ActivityRules.invalid(List.of("id"));
        }
        ActivityFollowers.Follower me = followers.me();
        ZoneId zone = zone();
        return db.tx().inGroup(() -> {
            ActivityData.Row a = lock(ofMine(signupId, me).activityId());
            // Read again: it may have changed while waiting for the lock.
            SignupData.Row s = ofMine(signupId, me);
            requireSign(me, s.memberId());
            if (!signatureId.equals(s.signatureId())) {
                requireToSign(s, a, zone);
                int version = sign(a, shown, List.of(new Item(signatureId, s.memberId())));
                book.sign(s, a, signatureId, version, SignupBook.Actor.family(me.account()));
            }
            return view(signupId, a, zone, me);
        });
    }

    @Override
    public Signup cancel(UUID signupId) {
        ActivityFollowers.Follower me = followers.me();
        ZoneId zone = zone();
        return db.tx().inGroup(() -> {
            ActivityData.Row a = lock(ofMine(signupId, me).activityId());
            SignupData.Row s = ofMine(signupId, me);
            requireSign(me, s.memberId());
            if (s.live()) {
                requireInTime(s, a, zone);
                book.end(s, AUTHORIZATION_PENDING.equals(s.status()) ? DECLINED : CANCELLED, SignupBook.Actor.family(me.account()),
                        SignupBook.BY_FAMILY);
                book.fill(a, zone);
            }
            return view(signupId, a, zone, me);
        });
    }

    /** The activity, locked, if it takes sign-ups and calls each of those members, whom the account has to sign for. */
    private ActivityData.Row forFamily(UUID id, ActivityFollowers.Follower me, List<Item> items) {
        if (data.visible(id, me).filter(a -> a.content().signUp() != null).isEmpty()) {
            throw notFound();
        }
        ActivityData.Row a = lock(id);
        Set<UUID> called = new HashSet<>();
        me.calledTo(a, Set.of()).forEach(m -> called.add(m.id()));
        for (Item i : items) {
            if (!called.contains(i.memberId())) {
                throw notFound();
            }
            requireSign(me, i.memberId());
        }
        return a;
    }

    /** Those that are not a retry. An id that is already something else's is a conflict. */
    private List<Item> fresh(ActivityData.Row a, List<Item> items) {
        List<Item> r = new ArrayList<>();
        for (Item i : items) {
            Optional<SignupData.Row> existing = signups.find(i.id());
            if (existing.isEmpty()) {
                r.add(i);
            } else if (!existing.get().activityId().equals(a.id()) || !existing.get().memberId().equals(i.memberId())) {
                throw conflict();
            }
        }
        return r;
    }

    private void requireOpen(ActivityData.Row a, ZoneId zone, List<Item> fresh) {
        String reason = ActivityTimes.closed(a.status(), a.content().dates(), a.content().signUp().until(), zone, clock.instant());
        if (reason != null) {
            throw closed(reason);
        }
        requireNone(a, fresh);
    }

    private void requireNone(ActivityData.Row a, List<Item> items) {
        SignupData.Current current = signups.current(List.of(a.id()), items.stream().map(Item::memberId).toList());
        for (Item i : items) {
            if (current.live(a.id(), i.memberId()) != null) {
                throw alreadySignedUp(i.memberId());
            }
        }
    }

    private static BusinessError full(SignupData.Counts counts, ActivityData.Row a, boolean waitlist) {
        // With somebody waiting, what is free is theirs.
        int free = waitlist && counts.waiting() > 0 ? 0 : counts.free(a.content());
        return new BusinessError("activity-full", 409, waitlist ? Map.of("freePlaces", free, "waitlist", true) : Map.of("freePlaces", free));
    }

    private void requireToSign(SignupData.Row s, ActivityData.Row a, ZoneId zone) {
        String lacks = SignupData.authorization(s, a);
        if (lacks == null || SIGNED.equals(lacks)) {
            throw ActivitySignupStateMachine.notOpen(s.status());
        }
        if (PLACE_OFFERED.equals(s.status()) && !clock.instant().isBefore(s.offeredUntil())) {
            throw new BusinessError("activity-offer-expired", 409);
        }
        requireInTime(s, a, zone);
    }

    private void requireInTime(SignupData.Row s, ActivityData.Row a, ZoneId zone) {
        if (!SignupData.inTime(s, a, zone, clock.instant())) {
            throw closed(Activities.CLOSED_STARTED);
        }
    }

    private static void requireSign(ActivityFollowers.Follower me, UUID member) {
        if (!me.canSign().contains(member)) {
            throw new BusinessError("missing-right", 403, Map.of("right", "sign"));
        }
    }

    /** One of a member whose activities the account follows. */
    private SignupData.Row ofMine(UUID id, ActivityFollowers.Follower me) {
        return signups.find(id).filter(s -> me.members().stream().anyMatch(m -> m.id().equals(s.memberId())))
                .orElseThrow(ActivitySignupsJdbc::notFound);
    }

    /**
     * Signs the version of the authorization the activity has now. Returns which one was signed: a signature made by an
     * attempt that did not finish may be of an earlier one, and then it has to be signed again.
     */
    private int sign(ActivityData.Row a, Shown n, List<Item> items) {
        return authorizations.sign(a.id(), a.text().id(), new Signatures.NewSignatures(n.versionId(), n.language(), n.wording(), n.sha256(),
                items.stream().map(i -> new Signatures.Item(i.id(), i.memberId(), null)).toList(), n.appVersion())).stream()
                .mapToInt(Signatures.Signature::textVersion).min().orElseThrow();
    }

    private void add(ActivityData.Row a, Item i, String status, SignupBook.Actor actor, Integer signedVersion) {
        if (!book.add(a, i.id(), i.memberId(), status, actor, signedVersion)) {
            throw conflict(); // The id exists in another group.
        }
    }

    private Signup view(UUID id, ActivityData.Row a, ZoneId zone, ActivityFollowers.Follower me) {
        SignupData.Row s = signups.find(id).orElseThrow();
        return signups.view(s, a, zone, me.canSign().contains(s.memberId()));
    }

    private static void requireItems(List<Item> items) {
        Set<UUID> ids = new HashSet<>();
        Set<UUID> members = new HashSet<>();
        if (items == null || items.isEmpty() || items.size() > MAX_ITEMS || items.stream().anyMatch(i -> i == null || i.id() == null
                || i.memberId() == null || !ids.add(i.id()) || !members.add(i.memberId()))) {
            throw ActivityRules.invalid(List.of("items"));
        }
    }

    // --- Kraal ------------------------------------------------------------------------------------------------

    /** One the account sees, published and with sign-ups. Inside the transaction. */
    private ActivityData.Row seen(ActivityWorkers.Worker w, UUID id, boolean lock) {
        return data.find(id, lock).filter(a -> w.sees(a) && a.content().signUp() != null && a.publishedAt() != null)
                .orElseThrow(ActivitySignupsJdbc::notFound);
    }

    @Override
    public Listed list(UUID activityId) {
        ActivityWorkers.Worker w = workers.me();
        record Read(ActivityData.Row a, List<SignupData.Row> rows, SignupData.Counts counts) {
        }
        Read r = db.tx().readOnly(() -> {
            ActivityData.Row a = seen(w, activityId, false);
            return new Read(a, signups.ofActivity(activityId), signups.counts(activityId));
        });
        Set<UUID> mine = permissions.membersWith(w.account(), Relations.VIEW_IN_KRAAL, r.rows().stream().map(SignupData.Row::memberId).toList());
        return new Listed(r.counts().summary(r.a().content()),
                entries(r.rows().stream().filter(s -> mine.contains(s.memberId())).toList(), r.a()));
    }

    /** With the names, and whether they have a health record for whoever can open it. */
    private List<Entry> entries(List<SignupData.Row> rows, ActivityData.Row a) {
        List<UUID> members = rows.stream().map(SignupData.Row::memberId).toList();
        Map<UUID, NoticeAudiences.PersonName> names = groups.people(members);
        Map<UUID, UUID> sectionOf = groups.sectionsOf(members);
        Map<UUID, Families.Section> sections = groups.sections(new HashSet<>(sectionOf.values()));
        Map<UUID, Boolean> records = health.filled(members);
        return rows.stream().map(s -> {
            NoticeAudiences.PersonName p = Objects.requireNonNull(names.get(s.memberId()));
            Families.Section section = sectionOf.containsKey(s.memberId()) ? sections.get(sectionOf.get(s.memberId())) : null;
            return new Entry(s.id(), s.memberId(), p.name(), p.surnames(),
                    section(section), s.status(),
                    SignupData.authorization(s, a), SignupData.complete(s, a), s.origin(), s.createdAt(), s.offeredUntil(),
                    records.get(s.memberId()));
        }).sorted(Comparator.comparingInt(ActivitySignupsJdbc::rank)
                .thenComparing(e -> WAITING.equals(e.status()) ? e.requestedAt() : Instant.EPOCH)
                .thenComparing(Entry::surnames).thenComparing(Entry::name).thenComparing(Entry::id)).toList();
    }

    /** First whoever lacks something, then who is complete, then the waiting list and at the end those not going. */
    private static int rank(Entry e) {
        return switch (e.status()) {
            case AUTHORIZATION_PENDING -> 0;
            case ACCEPTED -> e.complete() ? 2 : 1;
            case PLACE_OFFERED -> 3;
            case WAITING -> 4;
            default -> 5;
        };
    }

    private Entry entry(UUID id, ActivityData.Row a) {
        return entries(List.of(db.tx().readOnly(() -> signups.find(id)).orElseThrow()), a).get(0);
    }

    @Override
    public List<Candidate> candidates(UUID activityId) {
        ActivityWorkers.Worker w = workers.me();
        ZoneId zone = zone();
        Set<UUID> taken = new HashSet<>();
        ActivityData.Row a = db.tx().readOnly(() -> {
            ActivityData.Row row = seen(w, activityId, false);
            signups.live(activityId).forEach(s -> taken.add(s.memberId()));
            return row;
        });
        if (Activities.CANCELLED.equals(a.status()) || ActivityTimes.finished(a.content().dates(), zone, clock.instant())) {
            return List.of();
        }
        // Only those of the active group are in a section here: the account may be a scouter in another.
        Map<UUID, UUID> sectionOf = groups.sectionsOf(permissions.objectsWith(w.account(), Relations.SIGN_UP_ON_THE_SPOT, "member"));
        Set<UUID> sees = permissions.membersWith(w.account(), Relations.VIEW_IN_KRAAL, sectionOf.keySet());
        List<UUID> members = sees.stream().filter(m -> !taken.contains(m) && a.isFor(sectionOf.get(m))).toList();
        Map<UUID, Families.Section> sections = groups.sections(members.stream().map(sectionOf::get).distinct().toList());
        return groups.people(members).values().stream()
                .map(p -> new Candidate(p.personId(), p.name(), p.surnames(), section(sections.get(sectionOf.get(p.personId())))))
                .sorted(Comparator.comparing(Candidate::surnames).thenComparing(Candidate::name).thenComparing(Candidate::memberId)).toList();
    }

    private static Notices.Section section(Families.Section s) {
        return s == null ? null : new Notices.Section(s.id(), s.name(), s.type());
    }

    @Override
    public Entry signUpOnTheSpot(UUID activityId, Item item) {
        requireItems(item == null ? null : List.of(item));
        ActivityWorkers.Worker w = workers.me();
        UUID member = item.memberId();
        UUID section = groups.sectionsOf(List.of(member)).get(member);
        boolean sees = permissions.can(w.account(), Relations.VIEW_IN_KRAAL, FgaObject.member(member));
        boolean signsUp = sees && permissions.can(w.account(), Relations.SIGN_UP_ON_THE_SPOT, FgaObject.member(member));
        ZoneId zone = zone();
        ActivityData.Row a = db.tx().inGroup(() -> {
            ActivityData.Row row = seen(w, activityId, true);
            if (!sees || !row.isFor(section)) {
                throw notFound();
            }
            if (!signsUp) {
                throw new Forbidden();
            }
            if (!fresh(row, List.of(item)).isEmpty()) {
                if (Activities.CANCELLED.equals(row.status())) {
                    throw ActivityStateMachine.cancelled();
                }
                if (ActivityTimes.finished(row.content().dates(), zone, clock.instant())) {
                    throw new BusinessError("activity-finished", 409);
                }
                requireNone(row, List.of(item));
                requirePlace(row);
                add(row, item, AUTHORIZATION_PENDING, SignupBook.Actor.kraal(w.account()), null);
            }
            return row;
        });
        return entry(item.id(), a);
    }

    /** The kraal gives what is free, whoever waits. */
    private void requirePlace(ActivityData.Row a) {
        SignupData.Counts counts = signups.counts(a.id());
        Integer free = counts.free(a.content());
        if (free != null && free < 1) {
            throw full(counts, a, false);
        }
    }

    @Override
    public Entry offer(UUID activityId, UUID signupId) {
        ActivityWorkers.Worker w = workers.me();
        ZoneId zone = zone();
        ActivityData.Row a = db.tx().inGroup(() -> {
            ActivityData.Row row = seen(w, activityId, true);
            if (!w.manages(row)) {
                throw new Forbidden();
            }
            SignupData.Row s = signups.find(signupId).filter(x -> x.activityId().equals(activityId)).orElseThrow(ActivitySignupsJdbc::notFound);
            if (!PLACE_OFFERED.equals(s.status())) {
                ActivitySignupStateMachine.check(s.status(), PLACE_OFFERED);
                requireInTime(s, row, zone);
                requirePlace(row);
                book.offer(s, row, zone, SignupBook.Actor.kraal(w.account()));
            }
            return row;
        });
        return entry(signupId, a);
    }

    // --- By itself --------------------------------------------------------------------------------------------

    /** Inside the group's context. Each activity in its own transaction. */
    int expireOffers() {
        ZoneId zone = zone();
        int n = 0;
        for (UUID id : db.tx().readOnly(signups::withLateOffers)) {
            n += db.tx().inGroup(() -> {
                ActivityData.Row a = lock(id);
                int late = book.expire(a);
                book.fill(a, zone);
                return late;
            });
        }
        return n;
    }

    /** The member left the group: what has not started yet is no longer theirs. Inside the event's transaction. */
    void withdraw(UUID member) {
        ZoneId zone = zone();
        for (UUID id : signups.activitiesOf(member)) {
            ActivityData.Row a = lock(id);
            SignupData.Row s = signups.current(List.of(id), List.of(member)).live(id, member);
            if (s != null && !ActivityTimes.started(a.content().dates(), zone, clock.instant())) {
                book.end(s, CANCELLED, SignupBook.Actor.SYSTEM, SignupBook.MEMBER_WITHDRAWN);
                book.fill(a, zone);
            }
        }
    }
}
