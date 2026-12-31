package app.mikraal.treasury.internal;

import app.mikraal.groups.api.BillableMembers;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import app.mikraal.treasury.api.Payments;
import app.mikraal.treasury.api.TreasurySettings;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Package 13. What each member owes of the fees: at once for whoever already was in the group, and as a plan the treasury
 * confirms for whoever comes in. Always inside a transaction with the group set, one at a time for each group.
 */
class FeeBook {

    record FeeRow(UUID id, UUID round, String title, int amountCents, boolean allSections, List<UUID> sections, boolean siblingDiscount,
                  String status, Instant createdAt, List<LocalDate> dueDates) {
        boolean isFor(UUID section) {
            return allSections || sections.contains(section);
        }
    }

    record PlanRow(UUID id, UUID member, UUID round, String status, String reason, long version, Instant createdAt) {
    }

    record LineRow(UUID id, UUID fee, int position, String title, int parts, LocalDate dueDate, int baseCents, int discountCents, int amountCents,
                   boolean adjusted) {
    }

    /** What one instalment asks of a member. */
    private record Owed(FeeRow fee, int position, LocalDate dueDate, FeeCalculator.Part part) {
    }

    private final ModuleDb db;
    private final PaymentData data;
    private final PaymentBook book;
    private final TreasurySettingsJdbc settings;
    private final BillableMembers groups;
    private final Outbox outbox;
    private final Clock clock;

    FeeBook(ModuleDb db, PaymentData data, PaymentBook book, TreasurySettingsJdbc settings, BillableMembers groups, Outbox outbox, Clock clock) {
        this.db = db;
        this.data = data;
        this.book = book;
        this.settings = settings;
        this.groups = groups;
        this.outbox = outbox;
        this.clock = clock;
    }

    private Timestamp now() {
        return Timestamp.from(clock.instant());
    }

    /** A new fee and a new member at the same time: whichever comes second sees the other one. */
    void lock() {
        db.jdbc().sql("select pg_advisory_xact_lock(hashtextextended('treasury.fees:' || ?::text, 0))").param(CurrentContext.tenantRequired())
                .query((rs, n) -> n).list();
    }

    // --- Reading -----------------------------------------------------------------------------------------------

    private static final String FEES = """
            select f.id, f.round_id, f.title, f.amount_cents, f.all_sections, f.section_ids, f.sibling_discount, f.status, f.created_at,
              (select array_agg(i.due_date order by i.position) from fee_instalment i where i.fee_id = f.id) as due_dates from fee f\s""";

    Optional<FeeRow> fee(UUID id) {
        return db.jdbc().sql(FEES + "where f.id = ?").param(id).query(FeeBook::fee).optional();
    }

    List<FeeRow> fees() {
        return db.jdbc().sql(FEES + "order by f.created_at desc, f.id desc").query(FeeBook::fee).list();
    }

    private List<FeeRow> active(UUID round) {
        return db.jdbc().sql(FEES + "where f.round_id = ? and f.status = 'active' order by f.created_at, f.id").param(round).query(FeeBook::fee).list();
    }

    private static FeeRow fee(ResultSet rs, int n) throws SQLException {
        return new FeeRow(rs.getObject("id", UUID.class), rs.getObject("round_id", UUID.class), rs.getString("title"), rs.getInt("amount_cents"),
                rs.getBoolean("all_sections"), List.of((UUID[]) rs.getArray("section_ids").getArray()), rs.getBoolean("sibling_discount"),
                rs.getString("status"), rs.getTimestamp("created_at").toInstant(),
                java.util.Arrays.stream((java.sql.Date[]) rs.getArray("due_dates").getArray()).map(java.sql.Date::toLocalDate).toList());
    }

    private static final String PLANS = "select id, member_id, round_id, status, adjustment_reason, version, created_at from payment_plan ";

    List<PlanRow> proposed() {
        return db.jdbc().sql(PLANS + "where status = 'proposed' order by created_at, id").query(FeeBook::plan).list();
    }

    Optional<PlanRow> plan(UUID id, boolean lock) {
        return db.jdbc().sql(PLANS + "where id = ?" + (lock ? " for update" : "")).param(id).query(FeeBook::plan).optional();
    }

    private Optional<PlanRow> proposedOf(UUID member) {
        return db.jdbc().sql(PLANS + "where status = 'proposed' and member_id = ? for update").param(member).query(FeeBook::plan).optional();
    }

    private static PlanRow plan(ResultSet rs, int n) throws SQLException {
        return new PlanRow(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class), rs.getString(4), rs.getString(5),
                rs.getLong(6), rs.getTimestamp(7).toInstant());
    }

    Map<UUID, List<LineRow>> lines(Collection<UUID> plans) {
        Map<UUID, List<LineRow>> r = new HashMap<>();
        db.jdbc().sql("""
                select l.plan_id, l.id, l.fee_id, l.fee_position, f.title, (select count(*) from fee_instalment i where i.fee_id = f.id),
                  l.due_date, l.base_cents, l.discount_cents, l.amount_cents, l.adjusted
                from payment_plan_line l join fee f on f.id = l.fee_id where l.plan_id = any(?)
                order by l.due_date, f.title, l.fee_position, l.id""").param(plans.toArray(UUID[]::new))
                .query((rs, n) -> r.computeIfAbsent(rs.getObject(1, UUID.class), x -> new ArrayList<>()).add(new LineRow(rs.getObject(2, UUID.class),
                        rs.getObject(3, UUID.class), rs.getInt(4), rs.getString(5), rs.getInt(6), rs.getObject(7, LocalDate.class), rs.getInt(8),
                        rs.getInt(9), rs.getInt(10), rs.getBoolean(11)))).list();
        return r;
    }

    // --- What is owed ------------------------------------------------------------------------------------------

    private static List<Owed> owed(FeeRow fee, int siblings, TreasurySettings.SiblingDiscount discount) {
        int percent = fee.siblingDiscount() ? FeeCalculator.percent(siblings, discount.twoPercent(), discount.threeOrMorePercent()) : 0;
        List<FeeCalculator.Part> parts = FeeCalculator.parts(fee.amountCents(), percent, fee.dueDates().size());
        List<Owed> r = new ArrayList<>();
        for (int i = 0; i < parts.size(); i++) {
            r.add(new Owed(fee, i + 1, fee.dueDates().get(i), parts.get(i)));
        }
        return r;
    }

    private static PaymentBook.New payment(Owed o, UUID member) {
        return new PaymentBook.New(Ids.newId(), member, o.fee().round(), Payments.FEE, o.fee().id(), o.position(), null, null, null, null, o.fee().title(),
                o.part().baseCents(), o.part().discountCents(), o.part().amountCents(), null, o.dueDate());
    }

    /** Asks for a new fee of everyone it is for. Whoever has a plan to confirm gets it there. */
    void ask(FeeRow fee, List<BillableMembers.Member> members, UUID account) {
        List<UUID> ids = members.stream().filter(m -> fee.isFor(m.section().id())).map(BillableMembers.Member::id).toList();
        Map<UUID, UUID> plans = proposed().stream().collect(Collectors.toMap(PlanRow::member, PlanRow::id));
        Map<UUID, Set<UUID>> siblings = groups.siblings(ids);
        TreasurySettings.SiblingDiscount discount = settings.discount();
        List<PaymentBook.New> payments = new ArrayList<>();
        for (UUID member : ids) {
            List<Owed> owed = owed(fee, siblings.getOrDefault(member, Set.of()).size(), discount);
            if (plans.containsKey(member)) {
                addLines(plans.get(member), owed);
            } else {
                owed.stream().filter(o -> o.part().amountCents() > 0).forEach(o -> payments.add(payment(o, member)));
            }
        }
        announce(payments, book.requestAll(payments, PaymentBook.Actor.kraal(account)));
    }

    private void announce(List<PaymentBook.New> payments, Set<UUID> created) {
        payments.stream().filter(p -> created.contains(p.id())).collect(Collectors.groupingBy(PaymentBook.New::member,
                Collectors.mapping(PaymentBook.New::id, Collectors.toList()))).forEach(book::announce);
    }

    private void addLines(UUID plan, List<Owed> owed) {
        new JdbcTemplate(db.dataSource()).batchUpdate("""
                insert into payment_plan_line (id, tenant_id, plan_id, fee_id, fee_position, due_date, base_cents, discount_cents, amount_cents)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (plan_id, fee_id, fee_position) do nothing""",
                owed.stream().map(o -> new Object[] {Ids.newId(), CurrentContext.tenantRequired(), plan, o.fee().id(), o.position(), o.dueDate(),
                        o.part().baseCents(), o.part().discountCents(), o.part().amountCents()}).toList());
        db.jdbc().sql("update payment_plan set version = version + 1, updated_at = ? where id = ?").params(now(), plan).update();
    }

    /**
     * What is still to come of the active fees, for someone who is in the group now: directly if they renewed for this round, or as
     * a plan to confirm. What was already asked of them is not asked again. {@code renewed}: the round they renewed for, or null.
     */
    void comeIn(UUID member, UUID renewed, LocalDate today) {
        lock();
        Optional<BillableMembers.Member> m = groups.current().stream().filter(x -> x.id().equals(member)).findFirst();
        Optional<BillableMembers.Round> round = groups.openRound();
        if (m.isEmpty() || round.isEmpty() || (renewed != null && (!renewed.equals(round.get().id()) || proposedOf(member).isPresent()))) {
            return; // Whoever renews for the next round will owe its fees when they are set up.
        }
        Set<UUID> siblings = groups.siblings(Set.of(member)).getOrDefault(member, Set.of());
        TreasurySettings.SiblingDiscount discount = settings.discount();
        Set<String> asked = db.jdbc().sql("select fee_id || '/' || fee_position from payment where member_id = ? and fee_id is not null").param(member)
                .query(String.class).set();
        List<Owed> owed = active(round.get().id()).stream().filter(f -> f.isFor(m.get().section().id()))
                .flatMap(f -> owed(f, siblings.size(), discount).stream())
                .filter(o -> !o.dueDate().isBefore(today) && !asked.contains(o.fee().id() + "/" + o.position())).toList();
        if (renewed != null) {
            List<PaymentBook.New> payments = owed.stream().filter(o -> o.part().amountCents() > 0).map(o -> payment(o, member)).toList();
            announce(payments, book.requestAll(payments, PaymentBook.Actor.SYSTEM));
        } else if (!owed.isEmpty()) {
            propose(member, round.get().id(), owed);
        }
        siblings.forEach(s -> anotherSibling(s, today, discount));
    }

    private void propose(UUID member, UUID round, List<Owed> owed) {
        Optional<PlanRow> was = proposedOf(member);
        UUID plan = was.map(PlanRow::id).orElseGet(Ids::newId);
        if (was.isEmpty()) {
            db.jdbc().sql("insert into payment_plan (id, tenant_id, member_id, round_id, status, created_at, updated_at) values (?, ?, ?, ?, 'proposed', ?, ?)")
                    .params(plan, CurrentContext.tenantRequired(), member, round, now(), now()).update();
            outbox.publish(Event.of("treasury.payment-plan-proposed.v1", Map.of("planId", plan.toString(), "memberId", member.toString())));
        }
        addLines(plan, owed);
    }

    /** Lowers what is still to come for whoever has one more sibling. Never what was paid or adjusted, nor upwards. */
    private void anotherSibling(UUID member, LocalDate today, TreasurySettings.SiblingDiscount discount) {
        int siblings = groups.siblings(Set.of(member)).getOrDefault(member, Set.of()).size();
        Map<String, FeeCalculator.Part> parts = new HashMap<>();
        fees().stream().filter(FeeRow::siblingDiscount)
                .forEach(f -> owed(f, siblings, discount).forEach(o -> parts.put(f.id() + "/" + o.position(), o.part())));
        db.jdbc().sql("select id, fee_id || '/' || fee_position from payment where member_id = ? and kind = 'fee' and status = 'pending' and due_date >= ? order by id")
                .params(member, today).query((rs, n) -> Map.entry(rs.getObject(1, UUID.class), rs.getString(2))).list().forEach(e -> {
                    FeeCalculator.Part part = parts.get(e.getValue());
                    PaymentData.Row p = data.lock(e.getKey()).orElseThrow();
                    if (part != null && !p.adjusted() && part.amountCents() < p.amountCents() && part.amountCents() > 0) {
                        book.change(p, p.title(), part.baseCents(), part.discountCents(), p.dueDate());
                    }
                });
        proposedOf(member).ifPresent(plan -> lines(List.of(plan.id())).getOrDefault(plan.id(), List.of()).forEach(l -> {
            FeeCalculator.Part part = parts.get(l.fee() + "/" + l.position());
            if (part != null && !l.adjusted() && part.amountCents() < l.amountCents()) {
                db.jdbc().sql("update payment_plan_line set base_cents = ?, discount_cents = ?, amount_cents = ? where id = ?")
                        .params(part.baseCents(), part.discountCents(), part.amountCents(), l.id()).update();
                db.jdbc().sql("update payment_plan set version = version + 1, updated_at = ? where id = ?").params(now(), plan.id()).update();
            }
        }));
    }

    /** What is still to be paid is no longer asked for, and what waited to be confirmed never will be. */
    void leave(UUID member) {
        lock();
        data.unpaidOf(member).forEach(p -> book.over(p, PaymentBook.MEMBER_WITHDRAWN));
        proposedOf(member).ifPresent(p -> db.jdbc().sql("update payment_plan set status = 'cancelled', version = version + 1, updated_at = ? where id = ?")
                .params(now(), p.id()).update());
    }

    /** What nobody has sent a proof of, and what is still to be confirmed. */
    void cancelUnpaid(UUID fee, UUID account) {
        data.ofFee(fee).stream().filter(PaymentData.Row::toPay).forEach(p -> book.cancel(p, PaymentBook.Actor.kraal(account), PaymentBook.FEE_CLOSED));
        db.jdbc().sql("""
                update payment_plan p set version = version + 1, updated_at = ? where status = 'proposed'
                  and exists (select 1 from payment_plan_line l where l.plan_id = p.id and l.fee_id = ?)""").params(now(), fee).update();
        db.jdbc().sql("""
                update payment_plan_line l set amount_cents = 0, adjusted = true where l.fee_id = ?
                  and exists (select 1 from payment_plan p where p.id = l.plan_id and p.status = 'proposed')""").param(fee).update();
    }

    /**
     * The payments of a plan. An adjusted one asks for what the treasury decided and nothing else: the family is not shown a
     * discount that no longer adds up.
     */
    void confirm(PlanRow plan, UUID account) {
        List<PaymentBook.New> payments = lines(List.of(plan.id())).getOrDefault(plan.id(), List.of()).stream().filter(l -> l.amountCents() > 0)
                .map(l -> new PaymentBook.New(Ids.newId(), plan.member(), plan.round(), Payments.FEE, l.fee(), l.position(), null, null, null, null, l.title(),
                        l.adjusted() ? l.amountCents() : l.baseCents(), l.adjusted() ? 0 : l.discountCents(), l.amountCents(),
                        l.adjusted() ? plan.reason() : null, l.dueDate())).toList();
        db.jdbc().sql("""
                update payment_plan set status = ?, confirmed_by_account_id = ?, confirmed_at = ?, version = version + 1, updated_at = ? where id = ?""")
                .params(CONFIRMED, account, now(), now(), plan.id()).update();
        announce(payments, book.requestAll(payments, PaymentBook.Actor.kraal(account)));
    }

    static final String PROPOSED = "proposed";
    static final String CONFIRMED = "confirmed";
}
