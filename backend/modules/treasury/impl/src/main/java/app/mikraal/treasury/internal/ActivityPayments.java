package app.mikraal.treasury.internal;

import app.mikraal.activities.api.ActivityCharges;
import app.mikraal.groups.api.BillableMembers;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.EventConsumer;
import app.mikraal.platform.outbox.EventReceived;
import app.mikraal.treasury.api.Payments;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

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
            data.ofSignup(id(event, "signupId")).stream().findFirst()
                    .ifPresent(p -> book.over(p, REASONS.get(event.data().path("reason").asString())));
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
        for (ActivityCharges.Signup s : a.accepted()) {
            Optional<PaymentData.Row> last = data.ofSignup(s.id()).stream().findFirst();
            if (last.isPresent() && !becameFree(last.get())) {
                book.change(last.get(), a.title(), a.priceCents(), 0, day(a, last.get().dueDate()));
            } else {
                UUID id = Ids.newId();
                UUID round = groups.openRound().orElseThrow(PaymentManagementJdbc::noOpenRound).id();
                if (book.request(new PaymentBook.New(id, s.memberId(), round, Payments.ACTIVITY, null, null, s.id(), a.activityId(), a.title(),
                        a.priceCents(), 0, a.priceCents(), null, day(a, today)), PaymentBook.Actor.SYSTEM)) {
                    book.announce(s.memberId(), List.of(id));
                }
            }
        }
    }

    /** If it stopped being asked for because it was free, and it no longer is. What the treasury cancelled stays cancelled. */
    private boolean becameFree(PaymentData.Row p) {
        return Payments.CANCELLED.equals(p.status()) && PaymentBook.ACTIVITY_FREE.equals(data.steps(p.id()).getLast().reason());
    }

    /** The last day to sign up, if there is one; signed after it (by the kraal, on the spot), when it starts; and never a day that already passed. */
    private static LocalDate day(ActivityCharges.Charge a, LocalDate from) {
        return a.signupUntil() != null && !a.signupUntil().isBefore(from) ? a.signupUntil() : a.startDate().isBefore(from) ? from : a.startDate();
    }

    private static UUID id(EventReceived event, String field) {
        return UUID.fromString(event.data().path(field).asString());
    }
}
