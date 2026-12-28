package app.mikraal.app.bff.family;

import app.mikraal.access.api.Accounts;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.HomeReadAhead;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.pending.PendingProvider;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 09. The home of the family app: what is pending and what is in the group's hands, joined from every
 * {@link PendingProvider}. It only composes: each provider computes its items from the real state and checks its own
 * permissions; here they are checked again against the account's rights (S99), filtered by the person chosen, sorted
 * and grouped. A provider that fails is named in {@code unavailable} and the rest is shown: never «up to date» when it
 * is not known.
 */
@RestController
class HomeController {

    /** Pinned announcements shown here; the rest, on the board. */
    private static final int PINNED = 3;

    private static final Logger log = LoggerFactory.getLogger(HomeController.class);

    record HomeGroup(UUID id, String name) {
    }

    record HomePerson(UUID id, String name, boolean isMe) {
    }

    record HomeMember(UUID id, String name, boolean isMe) {
    }

    record HomeReference(UUID id, String name) {
    }

    record HomeTarget(String screen, List<UUID> memberIds, UUID referenceId, boolean forMe) {
    }

    record HomePendingItem(String kind, List<HomeMember> members, HomeReference reference, LocalDate deadline,
                           boolean overdue, boolean mandatory, Instant since, HomeTarget target) {
    }

    record HomePending(int total, List<HomePendingItem> items) {
    }

    record HomeInReview(String kind, List<HomeMember> members, HomeReference reference, Instant since, HomeTarget target) {
    }

    record HomeAnnouncement(UUID id, String title, LocalDate date, boolean read) {
    }

    record HomeBoard(List<HomeAnnouncement> pinned, int pinnedTotal, int unreadAnnouncements, int unreadNotices) {
    }

    record FamilyHome(String greetingName, HomeGroup group, List<HomePerson> people, boolean showSelector,
                      UUID selectedMemberId, HomePending pending, List<HomeInReview> inGroupHands, boolean complete,
                      List<String> unavailable, HomeBoard board, boolean upToDate, Instant generatedAt) {
    }

    private static final Comparator<PendingProvider.Pending> ORDER = Comparator
            .comparing((PendingProvider.Pending p) -> !p.overdue())
            .thenComparing(PendingProvider.Pending::deadline, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(p -> !p.mandatory())
            .thenComparing(PendingProvider.Pending::since, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(PendingProvider.Pending::kind)
            .thenComparing(p -> p.reference() == null ? "" : Objects.toString(p.reference().name(), ""))
            .thenComparing(p -> Objects.toString(p.member().name(), ""));

    private final List<PendingProvider> providers;
    private final HomeReadAhead readAhead;
    private final Families families;
    private final Accounts accounts;
    private final Groups groups;
    private final Clock clock;

    HomeController(List<PendingProvider> providers, HomeReadAhead readAhead, Families families, Accounts accounts, Groups groups,
                   Clock clock) {
        this.providers = providers.stream().sorted(Comparator.comparing(PendingProvider::key)).toList();
        this.readAhead = readAhead;
        this.families = families;
        this.accounts = accounts;
        this.groups = groups;
        this.clock = clock;
    }

    @GetMapping(path = "/v1/family/home", produces = "application/json")
    FamilyHome home(@RequestParam(name = "memberId", required = false) UUID memberId) {
        // Every area asks who the account's people are and what it can do about them: read once, for this answer only.
        return RequestMemo.during(() -> compose(memberId));
    }

    private FamilyHome compose(UUID memberId) {
        UUID tenant = CurrentContext.tenantId().orElse(null);
        readAhead.readAhead();
        List<Families.Managed> people = families.managedPeople();
        Map<UUID, Families.Managed> byId = new LinkedHashMap<>();
        people.forEach(p -> byId.put(p.id(), p));
        if (memberId != null && !byId.containsKey(memberId)) {
            throw new BusinessError("not-found", 404);
        }
        List<PendingProvider.Pending> pending = new ArrayList<>();
        List<PendingProvider.InReview> inReview = new ArrayList<>();
        List<String> unavailable = new ArrayList<>();
        HomeBoard board = null;
        for (PendingProvider provider : providers) {
            PendingProvider.Snapshot s;
            try {
                s = provider.snapshot();
            } catch (RuntimeException e) {
                // Only the provider and the kind of failure: a message could carry personal data.
                log.warn("Pending provider {} failed: {}", provider.key(), e.getClass().getSimpleName());
                unavailable.add(provider.key());
                continue;
            }
            if (s.board() != null) {
                board = board(s.board(), byId, memberId);
            }
            s.pending().stream().filter(p -> allowed(p.member(), p.requiredRight(), byId, memberId)).forEach(pending::add);
            s.inReview().stream().filter(r -> allowed(r.member(), r.requiredRight(), byId, memberId)).forEach(inReview::add);
        }
        List<HomePendingItem> items = group(pending);
        List<HomeInReview> hands = inReview.stream()
                .sorted(Comparator.comparing(PendingProvider.InReview::since, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(PendingProvider.InReview::kind))
                .map(r -> new HomeInReview(r.kind(), List.of(member(r.member())), reference(r.reference()), r.since(),
                        target(r.target(), r.member().id() == null ? List.of() : List.of(r.member().id()), r.member().isMe())))
                .toList();
        String name = accounts.me().name();
        HomeGroup group = tenant == null ? null : groups.name(tenant).map(n -> new HomeGroup(tenant, n)).orElse(null);
        boolean complete = unavailable.isEmpty();
        return new FamilyHome(name, group, people.stream().map(p -> new HomePerson(p.id(), p.name(), p.isMe())).toList(),
                people.size() > 1, memberId, new HomePending(items.size(), items), hands, complete, unavailable,
                board, complete && items.isEmpty(), clock.instant());
    }

    /**
     * Checked again here, whatever the provider did: an item about a member is shown only if the member is one of the
     * account's people and the account holds the right the item needs; one without a member (an enrollment) only if it
     * is the account's own.
     */
    private static boolean allowed(PendingProvider.Member who, String right, Map<UUID, Families.Managed> people, UUID filter) {
        if (who == null) {
            return false;
        }
        if (who.id() == null) {
            return PendingProvider.OWNER.equals(right) && filter == null;
        }
        return allowed(who.id(), right, people, filter);
    }

    private static boolean allowed(UUID member, String right, Map<UUID, Families.Managed> people, UUID filter) {
        Families.Managed m = people.get(member);
        return m != null && (filter == null || filter.equals(member)) && m.rights().contains(right);
    }

    /** Checked again too: only what is about someone whose notices the account receives (package 11). */
    private static HomeBoard board(PendingProvider.Board b, Map<UUID, Families.Managed> people, UUID filter) {
        Predicate<Set<UUID>> shown = members -> members.stream().anyMatch(m -> allowed(m, PendingProvider.NOTICES, people, filter));
        List<PendingProvider.Pinned> pinned = b.pinned().stream().filter(p -> shown.test(p.members())).toList();
        return new HomeBoard(pinned.stream().limit(PINNED).map(p -> new HomeAnnouncement(p.id(), p.title(), p.date(), p.read())).toList(),
                pinned.size(), (int) pinned.stream().filter(p -> !p.read()).count(),
                (int) b.unreadNotices().stream().filter(shown).count());
    }

    /** Items of several people with the same kind and the same document (or period) make one row. */
    private static List<HomePendingItem> group(List<PendingProvider.Pending> pending) {
        Map<String, List<PendingProvider.Pending>> groups = new LinkedHashMap<>();
        pending.stream().sorted(ORDER).forEach(p -> groups.computeIfAbsent(p.member().id() == null ? "enrollment/" + p.reference().id()
                        : p.kind() + "/" + (p.reference() == null ? p.target().referenceId() : p.reference().id()) + "/" + p.member().isMe(),
                k -> new ArrayList<>()).add(p));
        List<HomePendingItem> r = new ArrayList<>();
        for (List<PendingProvider.Pending> g : groups.values()) {
            PendingProvider.Pending first = g.get(0);
            List<PendingProvider.Pending> byName = g.stream()
                    .sorted(Comparator.comparing(p -> Objects.toString(p.member().name(), ""))).toList();
            List<UUID> ids = byName.stream().map(p -> p.member().id()).filter(Objects::nonNull).toList();
            r.add(new HomePendingItem(first.kind(), byName.stream().map(p -> member(p.member())).toList(),
                    reference(first.reference()), first.deadline(), g.stream().anyMatch(PendingProvider.Pending::overdue),
                    g.stream().anyMatch(PendingProvider.Pending::mandatory),
                    g.stream().map(PendingProvider.Pending::since).filter(Objects::nonNull).min(Comparator.naturalOrder()).orElse(null),
                    target(first.target(), ids, first.member().isMe())));
        }
        return r;
    }

    private static HomeMember member(PendingProvider.Member m) {
        return new HomeMember(m.id(), m.name(), m.isMe());
    }

    private static HomeReference reference(PendingProvider.Reference r) {
        return r == null ? null : new HomeReference(r.id(), r.name());
    }

    private static HomeTarget target(PendingProvider.Target t, List<UUID> members, boolean forMe) {
        return new HomeTarget(t.screen(), members, t.referenceId(), forMe);
    }
}
