package app.mikraal.treasury.internal;

import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.FamilyOrders;
import app.mikraal.treasury.api.FamilyPayments;
import app.mikraal.treasury.api.OrderForms;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Package 15. What a family orders. */
class FamilyOrdersJdbc implements FamilyOrders {

    private final ModuleDb db;
    private final OrderBook book;
    private final TreasurySettingsJdbc settings;
    private final TreasuryAccess access;

    FamilyOrdersJdbc(ModuleDb db, OrderBook book, TreasurySettingsJdbc settings, TreasuryAccess access) {
        this.db = db;
        this.book = book;
        this.settings = settings;
        this.access = access;
    }

    @Override
    public List<Form> forms() {
        TreasuryAccess.Payer me = access.payer();
        LocalDate today = access.today();
        return me.members().isEmpty() ? List.of() : db.tx().readOnly(() -> {
            List<OrderBook.OrderRow> orders = book.ofMembers(me.members().keySet());
            return book.forms().stream().map(f -> view(f, orders, me, today)).filter(f -> !f.members().isEmpty())
                    .sorted(Comparator.comparing(Form::open).reversed().thenComparing(f -> f.open() ? f.orderBy().toEpochDay() : -f.orderBy().toEpochDay()))
                    .toList();
        });
    }

    @Override
    public Form form(UUID id) {
        TreasuryAccess.Payer me = access.payer();
        LocalDate today = access.today();
        return db.tx().readOnly(() -> read(id, me, today));
    }

    private Form read(UUID id, TreasuryAccess.Payer me, LocalDate today) {
        Form f = view(book.form(id).orElseThrow(TreasuryAccess::notFound), book.ofMembers(me.members().keySet()), me, today);
        if (f.members().isEmpty()) {
            throw TreasuryAccess.notFound();
        }
        return f;
    }

    /** For whom it is, while it is open, and whoever ordered something. */
    private static Form view(OrderBook.FormRow f, List<OrderBook.OrderRow> orders, TreasuryAccess.Payer me, LocalDate today) {
        boolean open = f.open(today);
        Map<UUID, OrderBook.OrderRow> its = orders.stream().filter(o -> o.form().equals(f.id()))
                .collect(Collectors.toMap(OrderBook.OrderRow::member, Function.identity()));
        return new Form(f.id(), f.title(), f.description(), open, f.orderBy(), f.payBy(), f.items(),
                me.members().values().stream().filter(m -> its.containsKey(m.id()) || (open && f.isFor(m.sectionId())))
                        .sorted(Comparator.comparing(NoticeAudiences.Mine::isMe).reversed().thenComparing(NoticeAudiences.Mine::name))
                        .map(m -> new ForMember(new FamilyPayments.Member(m.id(), m.name(), m.isMe()), order(its.get(m.id()), open))).toList());
    }

    private static Order order(OrderBook.OrderRow o, boolean open) {
        return o == null ? null : new Order(o.id(), o.version(), o.lines(), o.totalCents(), o.payment(), o.paymentStatus(), open && editable(o),
                OrderForms.DELIVERED.equals(o.status()), o.placedAt());
    }

    private static boolean editable(OrderBook.OrderRow o) {
        return OrderForms.PLACED.equals(o.status()) && o.untouched();
    }

    @Override
    public Form place(UUID form, UUID order, UUID member, List<Choice> choices, int totalCents) {
        TreasuryAccess.Payer me = access.payer();
        LocalDate today = access.today();
        if (order == null) {
            throw TreasuryAccess.invalid("id");
        }
        NoticeAudiences.Mine m = me.member(member);
        return db.tx().inGroup(() -> {
            OrderBook.FormRow f = book.lockForm(form, false).orElseThrow(TreasuryAccess::notFound);
            if (!already(order, form, member)) {
                if (!f.isFor(m.sectionId())) {
                    throw TreasuryAccess.notFound();
                }
                open(f, today);
                settings.required();
                if (!book.place(order, f, member, OrderRules.lines(choices, f.items(), List.of(), totalCents), me.account()) && !already(order, form, member)) {
                    throw new BusinessError("order-exists", 409);
                }
            }
            return read(form, me, today);
        });
    }

    /** The same one sent again: whatever happened to it since then stays. */
    private boolean already(UUID order, UUID form, UUID member) {
        return book.order(order).map(o -> {
            if (!o.form().equals(form) || !o.member().equals(member)) {
                throw new BusinessError("conflict", 409);
            }
            return true;
        }).orElse(false);
    }

    private static void open(OrderBook.FormRow f, LocalDate today) {
        if (!f.open(today)) {
            throw OrderFormsJdbc.closed();
        }
    }

    @Override
    public Form change(UUID order, long version, List<Choice> choices, int totalCents) {
        TreasuryAccess.Payer me = access.payer();
        LocalDate today = access.today();
        return db.tx().inGroup(() -> {
            OrderBook.FormRow f = formOf(order, me);
            OrderBook.OrderRow o = book.lockOrder(order).orElseThrow(TreasuryAccess::notFound);
            if (o.version() != version) {
                throw new BusinessError("order-changed", 409);
            }
            requireEditable(o, f, today);
            book.change(o, f, OrderRules.lines(choices, f.items(), o.lines(), totalCents));
            return read(f.id(), me, today);
        });
    }

    @Override
    public Form cancel(UUID order) {
        TreasuryAccess.Payer me = access.payer();
        LocalDate today = access.today();
        return db.tx().inGroup(() -> {
            OrderBook.FormRow f = formOf(order, me);
            OrderBook.OrderRow o = book.lockOrder(order).orElseThrow(TreasuryAccess::notFound);
            if (!OrderForms.CANCELLED.equals(o.status())) {
                requireEditable(o, f, today);
                book.cancel(o, PaymentBook.Actor.family(me.account()));
            }
            NoticeAudiences.Mine m = me.member(o.member());
            Form r = view(book.form(f.id()).orElseThrow(), book.ofMembers(me.members().keySet()), me, today);
            // Somebody who changed section since then: it is said that nothing is left, instead of that it was never there.
            return r.members().isEmpty() ? new Form(r.id(), r.title(), r.description(), r.open(), r.orderBy(), r.payBy(), r.items(),
                    List.of(new ForMember(new FamilyPayments.Member(m.id(), m.name(), m.isMe()), null))) : r;
        });
    }

    private OrderBook.FormRow formOf(UUID order, TreasuryAccess.Payer me) {
        OrderBook.OrderRow o = book.order(order).orElseThrow(TreasuryAccess::notFound);
        me.member(o.member());
        return book.lockForm(o.form(), false).orElseThrow(TreasuryAccess::notFound);
    }

    /** With its payment locked: a proof may be on its way. */
    private void requireEditable(OrderBook.OrderRow o, OrderBook.FormRow f, LocalDate today) {
        if (!OrderForms.PLACED.equals(o.status())) {
            throw OrderStateMachine.notEditable(o.status());
        }
        open(f, today);
        if (!book.payment(o).orElseThrow().untouched()) {
            throw OrderStateMachine.notEditable(o.status());
        }
    }
}
