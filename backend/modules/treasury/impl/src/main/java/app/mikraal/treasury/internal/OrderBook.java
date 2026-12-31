package app.mikraal.treasury.internal;

import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.treasury.api.OrderForms;
import app.mikraal.treasury.api.Payments;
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
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Package 15. The forms, the orders and the one payment of each: the only place where they are written. Always inside a transaction
 * with the group set, and locking first the form, then the order and then its payment.
 */
class OrderBook {

    record FormRow(UUID id, UUID round, String title, String description, boolean allSections, List<UUID> sections, LocalDate orderBy, LocalDate payBy,
                   String status, long version, Instant createdAt, List<OrderForms.Item> items) {

        boolean open(LocalDate today) {
            return OrderForms.ACTIVE.equals(status) && !orderBy.isBefore(today);
        }

        boolean isFor(UUID section) {
            return section != null && (allSections || sections.contains(section));
        }
    }

    /** @param untouched its payment can still change: nobody transferred anything */
    record OrderRow(UUID id, UUID form, UUID member, String status, int totalCents, long version, Instant placedAt, Instant deliveredAt, UUID payment,
                    String paymentStatus, LocalDate dueDate, boolean untouched, List<OrderForms.Line> lines) {
    }

    private static final String ORDERS = """
            select o.id, o.form_id, o.member_id, o.status, o.total_cents, o.version, o.placed_at, o.delivered_at, p.id as payment_id,
              p.status as payment_status, p.due_date, p.status = 'pending' and not exists (select 1 from proof_pays x join proof y on y.id = x.proof_id
              where x.payment_id = p.id and y.sent_at is not null) as untouched
            from member_order o join payment p on p.order_id = o.id\s""";

    private final ModuleDb db;
    private final PaymentData payments;
    private final PaymentBook book;
    private final Clock clock;

    OrderBook(ModuleDb db, PaymentData payments, PaymentBook book, Clock clock) {
        this.db = db;
        this.payments = payments;
        this.book = book;
        this.clock = clock;
    }

    private Timestamp now() {
        return Timestamp.from(clock.instant());
    }

    // --- Forms -------------------------------------------------------------------------------------------------

    List<FormRow> forms() {
        return forms("order by created_at desc, id desc");
    }

    Optional<FormRow> form(UUID id) {
        return forms("where id = ?", id).stream().findFirst();
    }

    /** Whoever orders waits for whoever changes it, and the other way round, but not for each other. */
    Optional<FormRow> lockForm(UUID id, boolean toChange) {
        db.jdbc().sql("select id from order_form where id = ? for " + (toChange ? "update" : "share")).param(id).query(UUID.class).optional();
        return form(id);
    }

    private List<FormRow> forms(String which, Object... params) {
        List<FormRow> rows = db.jdbc().sql("select * from order_form " + which).params(params).query((rs, n) -> new FormRow(rs.getObject("id", UUID.class),
                rs.getObject("round_id", UUID.class), rs.getString("title"), rs.getString("description"), rs.getBoolean("all_sections"),
                List.of((UUID[]) rs.getArray("section_ids").getArray()), rs.getObject("order_by", LocalDate.class), rs.getObject("pay_by", LocalDate.class),
                rs.getString("status"), rs.getLong("version"), rs.getTimestamp("created_at").toInstant(), List.of())).list();
        Map<UUID, List<OrderForms.Item>> items = new HashMap<>();
        db.jdbc().sql("select * from order_form_item where form_id = any(?) and offered order by position")
                .param(rows.stream().map(FormRow::id).toArray(UUID[]::new))
                .query((rs, n) -> items.computeIfAbsent(rs.getObject("form_id", UUID.class), k -> new ArrayList<>()).add(new OrderForms.Item(
                        rs.getObject("id", UUID.class), rs.getString("name"), rs.getInt("price_cents"), List.of((String[]) rs.getArray("sizes").getArray()))))
                .list();
        return rows.stream().map(f -> new FormRow(f.id(), f.round(), f.title(), f.description(), f.allSections(), f.sections(), f.orderBy(), f.payBy(),
                f.status(), f.version(), f.createdAt(), items.getOrDefault(f.id(), List.of()))).toList();
    }

    /** False if that id is taken. */
    boolean create(UUID id, UUID round, OrderForms.Content c, UUID account) {
        int created = db.jdbc().sql("""
                insert into order_form (id, tenant_id, round_id, title, description, all_sections, section_ids, order_by, pay_by, status,
                  created_by_account_id, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?) on conflict (id) do nothing""")
                .params(id, CurrentContext.tenantRequired(), round, c.title(), c.description(), c.allSections(), c.sectionIds().toArray(UUID[]::new),
                        c.orderBy(), c.payBy(), account, now(), now()).update();
        if (created > 0) {
            items(id, c.items());
        }
        return created > 0;
    }

    void change(FormRow f, OrderForms.Content c) {
        db.jdbc().sql("""
                update order_form set title = ?, description = ?, all_sections = ?, section_ids = ?, order_by = ?, pay_by = ?, updated_at = ?,
                  version = version + 1 where id = ?""")
                .params(c.title(), c.description(), c.allSections(), c.sectionIds().toArray(UUID[]::new), c.orderBy(), c.payBy(), now(), f.id()).update();
        items(f.id(), c.items());
        if (!f.title().equals(c.title()) || !f.payBy().equals(c.payBy())) {
            for (OrderRow o : lockOrders(f.id())) {
                payment(o).ifPresent(p -> book.change(p, c.title(), p.baseCents(), 0, c.payBy()));
            }
        }
    }

    private void items(UUID form, List<OrderForms.Item> items) {
        db.jdbc().sql("update order_form_item set offered = false where form_id = ?").param(form).update();
        for (int i = 0; i < items.size(); i++) {
            OrderForms.Item x = items.get(i);
            db.jdbc().sql("""
                    insert into order_form_item (id, tenant_id, form_id, position, name, price_cents, sizes) values (?, ?, ?, ?, ?, ?, ?)
                    on conflict (form_id, id) do update set position = excluded.position, name = excluded.name, price_cents = excluded.price_cents,
                      sizes = excluded.sizes, offered = true""")
                    .params(x.id(), CurrentContext.tenantRequired(), form, i + 1, x.name(), x.priceCents(), x.sizes().toArray(String[]::new)).update();
        }
    }

    void close(UUID form, UUID account) {
        db.jdbc().sql("""
                update order_form set status = 'closed', closed_at = ?, closed_by_account_id = ?, updated_at = ?, version = version + 1
                where id = ? and status = 'active'""").params(now(), account, now(), form).update();
    }

    // --- Orders ------------------------------------------------------------------------------------------------

    List<OrderRow> orders(Collection<UUID> forms) {
        return orders("where o.form_id = any(?) order by o.placed_at, o.id", (Object) forms.toArray(UUID[]::new));
    }

    /** Without the cancelled ones. */
    List<OrderRow> ofMembers(Collection<UUID> members) {
        return orders("where o.member_id = any(?) and o.status <> 'cancelled'", (Object) members.toArray(UUID[]::new));
    }

    Optional<OrderRow> order(UUID id) {
        return orders("where o.id = ?", id).stream().findFirst();
    }

    Optional<OrderRow> lockOrder(UUID id) {
        db.jdbc().sql("select id from member_order where id = ? for update").param(id).query(UUID.class).optional();
        return order(id);
    }

    List<OrderRow> lockOrders(UUID form) {
        db.jdbc().sql("select id from member_order where form_id = ? order by id for update").param(form).query(UUID.class).list();
        return orders(List.of(form));
    }

    private List<OrderRow> orders(String which, Object... params) {
        List<OrderRow> rows = db.jdbc().sql(ORDERS + which).params(params).query(OrderBook::row).list();
        Map<UUID, List<OrderForms.Line>> lines = new HashMap<>();
        db.jdbc().sql("select * from member_order_line where order_id = any(?) order by position").param(rows.stream().map(OrderRow::id).toArray(UUID[]::new))
                .query((rs, n) -> lines.computeIfAbsent(rs.getObject("order_id", UUID.class), k -> new ArrayList<>()).add(new OrderForms.Line(
                        rs.getObject("item_id", UUID.class), rs.getString("name"), rs.getString("size").isEmpty() ? null : rs.getString("size"),
                        rs.getInt("quantity"), rs.getInt("price_cents")))).list();
        return rows.stream().map(o -> new OrderRow(o.id(), o.form(), o.member(), o.status(), o.totalCents(), o.version(), o.placedAt(), o.deliveredAt(),
                o.payment(), o.paymentStatus(), o.dueDate(), o.untouched(), lines.getOrDefault(o.id(), List.of()))).toList();
    }

    private static OrderRow row(ResultSet rs, int n) throws SQLException {
        return new OrderRow(rs.getObject("id", UUID.class), rs.getObject("form_id", UUID.class), rs.getObject("member_id", UUID.class),
                rs.getString("status"), rs.getInt("total_cents"), rs.getLong("version"), rs.getTimestamp("placed_at").toInstant(),
                PaymentData.instant(rs, "delivered_at"), rs.getObject("payment_id", UUID.class), rs.getString("payment_status"),
                rs.getObject("due_date", LocalDate.class), rs.getBoolean("untouched"), List.of());
    }

    /** False if that member already has one, or the id is taken. */
    boolean place(UUID id, FormRow f, UUID member, List<OrderForms.Line> lines, UUID account) {
        int total = Math.toIntExact(OrderRules.total(lines));
        int created = db.jdbc().sql("""
                insert into member_order (id, tenant_id, form_id, member_id, status, total_cents, placed_by_account_id, placed_at, updated_at)
                values (?, ?, ?, ?, 'placed', ?, ?, ?, ?) on conflict do nothing""")
                .params(id, CurrentContext.tenantRequired(), f.id(), member, total, account, now(), now()).update();
        if (created == 0) {
            return false;
        }
        write(id, lines);
        book.request(PaymentBook.New.order(member, f.round(), id, f.title(), total, f.payBy()), PaymentBook.Actor.family(account));
        return true;
    }

    void change(OrderRow o, FormRow f, List<OrderForms.Line> lines) {
        int total = Math.toIntExact(OrderRules.total(lines));
        db.jdbc().sql("delete from member_order_line where order_id = ?").param(o.id()).update();
        write(o.id(), lines);
        db.jdbc().sql("update member_order set total_cents = ?, updated_at = ?, version = version + 1 where id = ?").params(total, now(), o.id()).update();
        book.change(payment(o).orElseThrow(), f.title(), total, 0, f.payBy());
    }

    private void write(UUID order, List<OrderForms.Line> lines) {
        for (int i = 0; i < lines.size(); i++) {
            OrderForms.Line l = lines.get(i);
            db.jdbc().sql("""
                    insert into member_order_line (tenant_id, order_id, position, item_id, name, size, quantity, price_cents)
                    values (?, ?, ?, ?, ?, ?, ?, ?)""")
                    .params(CurrentContext.tenantRequired(), order, i + 1, l.itemId(), l.name(), OrderRules.size(l.size()), l.quantity(), l.priceCents()).update();
        }
    }

    /** With its payment locked and read once it is. */
    Optional<PaymentData.Row> payment(OrderRow o) {
        return payments.lock(o.payment());
    }

    /** What nobody paid is no longer asked for; what was paid is left for the treasury to refund. */
    void cancel(OrderRow o, PaymentBook.Actor actor) {
        cancelled(o, actor);
        payment(o).ifPresent(p -> {
            if (p.toPay()) {
                book.cancel(p, actor, PaymentBook.ORDER_CANCELLED);
            } else {
                book.over(p, PaymentBook.ORDER_CANCELLED);
            }
        });
    }

    private void cancelled(OrderRow o, PaymentBook.Actor actor) {
        OrderStateMachine.check(o.status(), OrderForms.CANCELLED);
        db.jdbc().sql("""
                update member_order set status = 'cancelled', cancelled_at = ?, cancelled_by = ?, cancelled_by_account_id = ?, updated_at = ?,
                  version = version + 1 where id = ?""").params(now(), actor.kind(), actor.account(), now(), o.id()).update();
    }

    void deliver(OrderRow o, boolean delivered, UUID account) {
        String to = delivered ? OrderForms.DELIVERED : OrderForms.PLACED;
        if (to.equals(o.status())) {
            return;
        }
        OrderStateMachine.check(o.status(), to);
        db.jdbc().sql("update member_order set status = ?, delivered_at = ?, delivered_by_account_id = ?, updated_at = ?, version = version + 1 where id = ?")
                .params(to, delivered ? now() : null, delivered ? account : null, now(), o.id()).update();
    }

    /** Whoever leaves no longer gets what was not paid. Their payments are closed like the rest, by {@link FeeBook#leave}. */
    void leave(UUID member) {
        db.jdbc().sql("select id from member_order where member_id = ? order by id for update").param(member).query(UUID.class).list();
        ofMembers(List.of(member)).stream().filter(o -> OrderForms.PLACED.equals(o.status()) && !Payments.PAID.equals(o.paymentStatus())
                && !Payments.CANCELLED.equals(o.paymentStatus())).forEach(o -> cancelled(o, PaymentBook.Actor.SYSTEM));
    }

    /** By item and size, as they are in the form. */
    static List<OrderForms.Units> units(List<OrderRow> orders, List<OrderForms.Item> items) {
        record Key(UUID item, String size) {
        }
        Map<Key, int[]> count = new HashMap<>();
        Map<UUID, String> names = new HashMap<>();
        for (OrderRow o : orders) {
            if (!OrderForms.CANCELLED.equals(o.status())) {
                for (OrderForms.Line l : o.lines()) {
                    int[] c = count.computeIfAbsent(new Key(l.itemId(), OrderRules.size(l.size())), k -> new int[2]);
                    c[0] += l.quantity();
                    c[1] += Payments.PAID.equals(o.paymentStatus()) ? l.quantity() : 0;
                    names.putIfAbsent(l.itemId(), l.name());
                }
            }
        }
        List<UUID> place = items.stream().map(OrderForms.Item::id).toList();
        Map<UUID, OrderForms.Item> now = items.stream().collect(Collectors.toMap(OrderForms.Item::id, i -> i));
        return count.entrySet().stream().map(e -> {
            UUID item = e.getKey().item();
            return new OrderForms.Units(item, now.containsKey(item) ? now.get(item).name() : names.get(item),
                    e.getKey().size().isEmpty() ? null : e.getKey().size(), e.getValue()[0], e.getValue()[1]);
        }).sorted(java.util.Comparator.comparingInt((OrderForms.Units u) -> last(place.indexOf(u.itemId()))).thenComparing(OrderForms.Units::name)
                .thenComparingInt(u -> now.containsKey(u.itemId()) ? last(now.get(u.itemId()).sizes().indexOf(u.size())) : 0)
                .thenComparing(u -> OrderRules.size(u.size()))).toList();
    }

    private static int last(int index) {
        return index < 0 ? Integer.MAX_VALUE : index;
    }
}
