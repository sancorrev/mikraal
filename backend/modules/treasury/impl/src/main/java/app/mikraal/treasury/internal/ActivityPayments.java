package app.mikraal.treasury.internal;

import app.mikraal.activities.api.Activities;
import app.mikraal.activities.api.ActivityCharges;
import app.mikraal.groups.api.BillableMembers;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.EventConsumer;
import app.mikraal.platform.outbox.EventReceived;
import app.mikraal.treasury.api.Payments;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Package 13. Whoever signs up for an activity with a price owes it. It looks at how things are now, not at what the event
 * said: repeated or late, they leave the same.
 */
class ActivityPayments implements EventConsumer {

    /** Why the activities module says a signup ended. */
    private static final Map<String, String> REASONS = Map.of("family", PaymentBook.SIGNUP_CANCELLED,
            "activity-cancelled", PaymentBook.ACTIVITY_CANCELLED, "member-withdrawn", PaymentBook.MEMBER_WITHDRAWN);

    private final ModuleDb db;
    private final PaymentData data;
    private final PaymentBook book;
    private final ActivityCharges activities;
    private final BillableMembers groups;
    private final TreasuryAccess access;

    ActivityPayments(ModuleDb db, PaymentData data, PaymentBook book, ActivityCharges activities, BillableMembers groups, TreasuryAccess access) {
        this.db = db;
        this.data = data;
        this.book = book;
        this.activities = activities;
        this.groups = groups;
        this.access = access;
    }

    @Override
    public String name() {
        return "treasury.activity-payments";
    }

    @Override
    public Set<String> types() {
        return Set.of("activities.signup-accepted.v1", "activities.signup-cancelled.v1", "activities.activity-changed.v1");
    }

    @Override
    public ModuleDb module() {
        return db;
    }

    @Override
    public void process(EventReceived event) {
        if ("activities.signup-cancelled.v1".equals(event.type())) {
            data.ofSignup(id(event, "signupId")).forEach(p -> book.over(p, REASONS.get(event.data().path("reason").asString())));
            return;
        }
        activities.charge(id(event, "activityId")).ifPresent(this::bring);
    }

    /** What is asked of each one, up to date with what the activity costs now. */
    private void bring(ActivityCharges.Charge a) {
        if (a.priceCents() == 0) {
            data.ofActivity(a.activityId()).forEach(p -> book.over(p, PaymentBook.ACTIVITY_FREE));
            return;
        }
        LocalDate today = access.today();
        a.accepted().forEach(s -> bring(a, s, today));
    }

    private void bring(ActivityCharges.Charge a, ActivityCharges.Signup s, LocalDate today) {
        List<PaymentData.Row> asked = data.ofSignup(s.id()).stream().filter(p -> !askedForAgain(p)).toList();
        if (!asked.isEmpty() && asked.stream().noneMatch(p -> p.toPay() || Payments.IN_REVIEW.equals(p.status()))) {
            return; // It is settled: a change of price does not open it again.
        }
        List<Activities.Instalment> plan = plan(a, asked, today);
        Map<Integer, PaymentData.Row> open = asked.stream().filter(PaymentData.Row::untouched)
                .collect(Collectors.toMap(PaymentData.Row::position, Function.identity()));
        Map<Integer, Integer> fixed = asked.stream().filter(p -> !p.untouched())
                .collect(Collectors.toMap(PaymentData.Row::position, PaymentData.Row::amountCents, Integer::sum));
        List<SignupInstalments.Part> parts = SignupInstalments.open(plan, fixed, open.keySet());
        int of = Stream.of(Stream.of(plan.size()), fixed.keySet().stream(), parts.stream().map(SignupInstalments.Part::position)).flatMap(Function.identity())
                .mapToInt(Integer::intValue).max().orElseThrow();
        List<UUID> created = new ArrayList<>();
        for (SignupInstalments.Part p : parts) {
            PaymentData.Row was = open.remove(p.position());
            if (was != null) {
                book.change(was, a.title(), p.amountCents(), 0, p.dueDate());
                continue;
            }
            UUID id = Ids.newId();
            UUID round = groups.openRound().orElseThrow(PaymentManagementJdbc::noOpenRound).id();
            if (book.request(new PaymentBook.New(id, s.memberId(), round, Payments.ACTIVITY, null, p.position(), of, s.id(), a.activityId(), null, a.title(),
                    p.amountCents(), 0, p.amountCents(), null, p.dueDate()), PaymentBook.Actor.SYSTEM)) {
                created.add(id);
            }
        }
        open.values().forEach(p -> book.cancel(p, PaymentBook.Actor.SYSTEM, PaymentBook.INSTALMENTS_CHANGED));
        book.numbered(s.id(), of);
        book.announce(s.memberId(), created);
    }

    /** Whoever signed up when a part had passed keeps what they were told then: it is added to the next one. */
    private List<Activities.Instalment> plan(ActivityCharges.Charge a, List<PaymentData.Row> asked, LocalDate today) {
        LocalDate since = asked.stream().map(p -> LocalDate.ofInstant(p.createdAt(), access.zone())).min(Comparator.naturalOrder()).orElse(today);
        List<Activities.Instalment> parts = ActivityCharges.owedFrom(a.instalments(), since);
        LocalDate from = asked.stream().map(PaymentData.Row::dueDate).min(Comparator.naturalOrder()).orElse(today);
        return parts.isEmpty() ? List.of(new Activities.Instalment(day(a, from), a.priceCents())) : parts;
    }

    /** What stopped being asked for because of the activity, and not because the treasury decided so, can be asked for again. */
    private boolean askedForAgain(PaymentData.Row p) {
        return Payments.CANCELLED.equals(p.status()) && Set.of(PaymentBook.ACTIVITY_FREE, PaymentBook.INSTALMENTS_CHANGED)
                .contains(Objects.requireNonNullElse(data.steps(p.id()).getLast().reason(), ""));
    }

    /** The last day to sign up, if there is one; signed after it (by the kraal, on the spot), when it starts; and never a day that already passed. */
    private static LocalDate day(ActivityCharges.Charge a, LocalDate from) {
        return a.signupUntil() != null && !a.signupUntil().isBefore(from) ? a.signupUntil() : a.startDate().isBefore(from) ? from : a.startDate();
    }

    private static UUID id(EventReceived event, String field) {
        return UUID.fromString(event.data().path(field).asString());
    }
}
