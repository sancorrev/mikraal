package app.mikraal.treasury.internal;

import static app.mikraal.treasury.api.Payments.CANCELLED;
import static app.mikraal.treasury.api.Payments.IN_REVIEW;
import static app.mikraal.treasury.api.Payments.PAID;
import static app.mikraal.treasury.api.Payments.PENDING;
import static app.mikraal.treasury.api.Payments.REJECTED;
import static app.mikraal.treasury.api.Payments.TRANSFER;

import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.treasury.api.Payments;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Package 13. The writes of a payment, the only place where its state changes: each step is written down with who took it and
 * what other modules need to know is published. Always inside a transaction with the group set and its row locked.
 */
class PaymentBook {

    /** Who takes a step. */
    record Actor(String kind, UUID account) {
        static final Actor SYSTEM = new Actor("system", null);

        static Actor family(UUID account) {
            return new Actor("family", account);
        }

        static Actor kraal(UUID account) {
            return new Actor("kraal", account);
        }
    }

    /** Why it is no longer asked for, or has to be refunded. */
    static final String SIGNUP_CANCELLED = "signup-cancelled";
    static final String ACTIVITY_CANCELLED = "activity-cancelled";
    static final String ACTIVITY_FREE = "activity-free";
    static final String MEMBER_WITHDRAWN = "member-withdrawn";
    static final String FEE_CLOSED = "fee-closed";
    static final String INSTALMENTS_CHANGED = "instalments-changed";
    static final String ORDER_CANCELLED = "order-cancelled";

    /**
     * What is asked for. {@code fee} and {@code position}, for an instalment of a fee; {@code signup}, {@code activity} and
     * {@code position} of how many {@code parts}, for an activity; {@code order}, for what a family ordered.
     *
     * @param adjustmentReason if the treasury changed what it should be, why
     */
    record New(UUID id, UUID member, UUID round, String kind, UUID fee, Integer position, Integer parts, UUID signup, UUID activity, UUID order,
               String title, int baseCents, int discountCents, int amountCents, String adjustmentReason, LocalDate dueDate) {

        static New order(UUID member, UUID round, UUID order, String title, int cents, LocalDate dueDate) {
            return new New(Ids.newId(), member, round, Payments.ORDER, null, null, null, null, null, order, title, cents, 0, cents, null, dueDate);
        }
    }

    private static final int ATTEMPTS = 10;

    private final ModuleDb db;
    private final PaymentData data;
    private final Receipts receipts;
    private final Outbox outbox;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    PaymentBook(ModuleDb db, PaymentData data, Receipts receipts, Outbox outbox, Clock clock) {
        this.db = db;
        this.data = data;
        this.receipts = receipts;
        this.outbox = outbox;
        this.clock = clock;
    }

    private Timestamp now() {
        return Timestamp.from(clock.instant());
    }

    private static final String INSERT = """
            insert into payment (id, tenant_id, member_id, round_id, kind, fee_id, fee_position, source_id, source_position, source_parts, activity_id,
              order_id, title, base_cents, discount_cents, amount_cents, adjusted, adjustment_reason, due_date, reference, method, status, created_by_account_id,
              created_at, updated_at)
            values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?) on conflict do nothing""";
    private static final String STEP = """
            insert into payment_transition (id, tenant_id, payment_id, from_status, to_status, actor, actor_account_id, reason, occurred_at)
            values (?, ?, ?, ?, ?, ?, ?, ?, ?)""";

    /** False if there is already one with that id, of that instalment or of that signup: nothing is asked for twice. */
    boolean request(New p, Actor actor) {
        for (int i = 0; i < ATTEMPTS; i++) {
            if (db.jdbc().sql(INSERT).params(row(p, actor)).update() > 0) {
                step(p.id(), null, PENDING, actor, null);
                return true;
            }
            if (db.jdbc().sql("""
                    select exists (select 1 from payment where id = ? or (source_id = ? and coalesce(source_position, 1) = ? and status <> 'cancelled')
                      or (member_id = ? and fee_id = ? and fee_position = ?) or order_id = ?)""")
                    .params(p.id(), p.signup(), p.position(), p.member(), p.fee(), p.position(), p.order()).query(Boolean.class).single()
                    || i == ATTEMPTS - 1) {
                return false; // On the last one, the id is of another group.
            }
        }
        return false;
    }

    /** Many at once, of members who are not told apart. Returns those created. */
    Set<UUID> requestAll(List<New> all, Actor actor) {
        if (all.isEmpty()) {
            return Set.of();
        }
        UUID tenant = CurrentContext.tenantRequired();
        JdbcTemplate jdbc = new JdbcTemplate(db.dataSource());
        int[] created = jdbc.batchUpdate(INSERT, all.stream().map(p -> row(p, actor)).toList());
        List<New> done = new ArrayList<>();
        Set<UUID> r = new HashSet<>();
        for (int i = 0; i < created.length; i++) {
            if (created[i] > 0) {
                done.add(all.get(i));
                r.add(all.get(i).id());
            } else if (request(all.get(i), actor)) {
                r.add(all.get(i).id()); // Its reference was taken.
            }
        }
        jdbc.batchUpdate(STEP, done.stream().map(p -> new Object[] {Ids.newId(), tenant, p.id(), null, PENDING, actor.kind(), actor.account(), null,
                now()}).toList());
        return r;
    }

    private Object[] row(New p, Actor actor) {
        return new Object[] {p.id(), CurrentContext.tenantRequired(), p.member(), p.round(), p.kind(), p.fee(),
                p.fee() == null ? null : p.position(), p.signup(), p.signup() == null ? null : p.position(), p.signup() == null ? null : p.parts(),
                p.activity(), p.order(), p.title(), p.baseCents(), p.discountCents(), p.amountCents(), p.adjustmentReason() != null, p.adjustmentReason(),
                p.dueDate(), PaymentReference.create(p.title(), p.dueDate().getYear(), random), TRANSFER, actor.account(), now(), now()};
    }

    /** Tells once, for each member, that there is something new to pay. */
    void announce(UUID member, Collection<UUID> payments) {
        if (!payments.isEmpty()) {
            outbox.publish(Event.of("treasury.payments-requested.v1", Map.of("memberId", member.toString(),
                    "paymentIds", payments.stream().map(UUID::toString).sorted().toList())));
        }
    }

    void sent(List<PaymentData.Row> transfer, UUID account) {
        transfer.forEach(p -> move(p, IN_REVIEW, Actor.family(account), null));
    }

    /** The money arrived, for all that the transfer pays: its only receipt is issued in the same transaction. */
    void paid(List<PaymentData.Row> transfer, Actor actor, LocalDate today, Receipts.Content content) {
        paid(transfer, null, actor, today, content);
    }

    /** @param byHand what marks it as paid without a proof (package 17), or null */
    void paid(List<PaymentData.Row> transfer, UUID byHand, Actor actor, LocalDate today, Receipts.Content content) {
        for (PaymentData.Row p : transfer) {
            PaymentStateMachine.check(p.status(), PAID);
            db.jdbc().sql("update payment set verified_cents = amount_cents, paid_at = ?, status = 'paid', updated_at = ?, version = version + 1 where id = ?")
                    .params(now(), now(), p.id()).update();
            step(p.id(), p.status(), PAID, actor, null);
        }
        PaymentData.Row first = lead(transfer);
        UUID receipt = receipts.issue(first.id(), byHand, today, content);
        Map<String, Object> d = new HashMap<>(Map.of("paymentId", first.id().toString(), "memberId", first.memberId().toString(), "kind", first.kind()));
        if (transfer.size() > 1) {
            d.put("alsoPaid", transfer.stream().filter(p -> p != first).map(p -> p.id().toString()).toList());
        }
        if (first.signupId() != null) {
            d.put("signupId", first.signupId().toString());
            d.put("signupSettled", data.settled(first.signupId()));
        }
        outbox.publish(Event.of("treasury.payment-verified.v1", d));
        outbox.publish(Event.of("treasury.receipt-issued.v1", Map.of("receiptId", receipt.toString(), "paymentId", first.id().toString(),
                "memberId", first.memberId().toString())));
        transfer.stream().filter(p -> p.overReason() != null).forEach(p -> refund(p, p.overReason()));
    }

    /** It was marked by hand and it was not so: all that shared the receipt go back to how they were. */
    void reopened(List<PaymentData.Row> paid, Actor actor) {
        for (PaymentData.Row p : paid) {
            String before = data.steps(p.id()).getLast().from();
            PaymentStateMachine.check(p.status(), before);
            db.jdbc().sql("update payment set verified_cents = null, paid_at = null, status = ?, updated_at = ?, version = version + 1 where id = ?")
                    .params(before, now(), p.id()).update();
            step(p.id(), p.status(), before, actor, null);
        }
        PaymentData.Row first = lead(paid);
        Map<String, Object> d = new HashMap<>(Map.of("paymentId", first.id().toString(), "memberId", first.memberId().toString()));
        if (paid.size() > 1) {
            d.put("alsoReopened", paid.stream().filter(p -> p != first).map(p -> p.id().toString()).toList());
        }
        if (first.signupId() != null) {
            d.put("signupId", first.signupId().toString());
        }
        outbox.publish(Event.of("treasury.payment-reopened.v1", d));
    }

    static PaymentData.Row lead(List<PaymentData.Row> transfer) {
        return transfer.stream().filter(PaymentData.Row::leads).findFirst().orElseThrow();
    }

    /** The one with the reference needs another proof; the others it paid stay as they were before it was sent. */
    void rejected(List<PaymentData.Row> transfer, Actor actor) {
        PaymentData.Row first = lead(transfer);
        for (PaymentData.Row p : transfer) {
            if (p != first) {
                move(p, data.steps(p.id()).getLast().from(), actor, null);
                if (p.overReason() != null) {
                    cancel(data.find(p.id()).orElseThrow(), Actor.SYSTEM, p.overReason());
                }
            }
        }
        rejected(first, actor);
    }

    /** With nothing left to pay for, it is cancelled instead of asking for another proof. */
    private void rejected(PaymentData.Row p, Actor actor) {
        move(p, REJECTED, actor, null);
        if (p.overReason() != null) {
            cancel(data.find(p.id()).orElseThrow(), Actor.SYSTEM, p.overReason());
            return;
        }
        outbox.publish(Event.of("treasury.payment-rejected.v1", Map.of("paymentId", p.id().toString(), "memberId", p.memberId().toString())));
    }

    void cancel(PaymentData.Row p, Actor actor, String reason) {
        move(p, CANCELLED, actor, reason);
    }

    /** The treasury decides not to ask for it. What it was for goes on: an activity counts it as settled. */
    void waive(PaymentData.Row p, Actor actor) {
        cancel(p, actor, null);
        if (p.signupId() != null) {
            outbox.publish(Event.of("treasury.payment-waived.v1", Map.of("paymentId", p.id().toString(), "memberId", p.memberId().toString(),
                    "signupId", p.signupId().toString(), "signupSettled", data.settled(p.signupId()))));
        }
    }

    /**
     * What it was for is not going to happen: what nobody paid is no longer asked for, what waits for the treasury gets its
     * answer first, and what was paid is left for the treasury to decide.
     */
    void over(PaymentData.Row p, String reason) {
        switch (p.status()) {
            case PENDING, REJECTED -> cancel(p, Actor.SYSTEM, reason);
            case IN_REVIEW -> db.jdbc().sql("update payment set over_reason = coalesce(over_reason, ?), updated_at = ? where id = ?")
                    .params(reason, now(), p.id()).update();
            case PAID -> refund(p, reason);
            default -> { }
        }
    }

    private void refund(PaymentData.Row p, String reason) {
        int created = db.jdbc().sql("insert into refund (payment_id, tenant_id, reason, due_since) values (?, ?, ?, ?) on conflict do nothing")
                .params(p.id(), CurrentContext.tenantRequired(), reason, now()).update();
        if (created > 0) {
            outbox.publish(Event.of("treasury.refund-due.v1", Map.of("paymentId", p.id().toString(), "memberId", p.memberId().toString())));
        }
    }

    /**
     * Only before a first proof: after one that was not good, the family already transferred that amount. Its reference stays:
     * whoever wrote it down can still use it.
     */
    void change(PaymentData.Row p, String title, int baseCents, int discountCents, LocalDate dueDate) {
        if (!p.untouched() || (p.title().equals(title) && p.baseCents() == baseCents && p.discountCents() == discountCents && p.dueDate().equals(dueDate))) {
            return;
        }
        db.jdbc().sql("""
                update payment set title = ?, base_cents = ?, discount_cents = ?, amount_cents = ?, due_date = ?, updated_at = ?, version = version + 1,
                  overdue_told_at = case when due_date = ? then overdue_told_at end where id = ?""")
                .params(title, baseCents, discountCents, baseCents - discountCents, dueDate, now(), dueDate, p.id()).update();
    }

    /** How many parts its signup has now: only what the family reads («1 of 3»). */
    void numbered(UUID signup, int parts) {
        db.jdbc().sql("""
                update payment set source_position = coalesce(source_position, 1), source_parts = ?
                where source_id = ? and status <> 'cancelled' and source_parts is distinct from ?""")
                .params(parts, signup, parts).update();
    }

    /** Those whose day passed without a proof and nobody was told of. Returns how many. */
    int tellOverdue(LocalDate today) {
        var late = db.jdbc().sql("""
                update payment set overdue_told_at = ? where status in ('pending', 'rejected') and due_date < ? and overdue_told_at is null
                returning id, member_id""").params(now(), today)
                .query((rs, n) -> Map.entry(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class))).list();
        late.forEach(p -> outbox.publish(Event.of("treasury.payment-overdue.v1",
                Map.of("paymentId", p.getKey().toString(), "memberId", p.getValue().toString()))));
        return late.size();
    }

    private void move(PaymentData.Row p, String to, Actor actor, String reason) {
        PaymentStateMachine.check(p.status(), to);
        db.jdbc().sql("update payment set status = ?, updated_at = ?, version = version + 1 where id = ?").params(to, now(), p.id()).update();
        step(p.id(), p.status(), to, actor, reason);
        if (p.toPay()) {
            outbox.publish(Event.of("treasury.payment-no-longer-due.v1", Map.of("paymentId", p.id().toString(), "memberId", p.memberId().toString())));
        }
    }

    private void step(UUID payment, String from, String to, Actor actor, String reason) {
        db.jdbc().sql(STEP)
                .params(Ids.newId(), CurrentContext.tenantRequired(), payment, from, to, actor.kind(), actor.account(), reason, now()).update();
    }
}
