package app.mikraal.treasury.internal;

import app.mikraal.groups.api.BillableMembers;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.OrderForms;
import app.mikraal.treasury.api.PaymentManagement;
import app.mikraal.treasury.api.Payments;
import java.text.Collator;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/** Package 15. The order forms, for the treasury. */
class OrderFormsJdbc implements OrderForms {

    private static final int MAX_AT_ONCE = 500;

    private final ModuleDb db;
    private final OrderBook book;
    private final TreasurySettingsJdbc settings;
    private final TreasuryAccess access;
    private final BillableMembers groups;
    private final NoticeAudiences people;
    private final PaymentManagementJdbc payments;

    OrderFormsJdbc(ModuleDb db, OrderBook book, TreasurySettingsJdbc settings, TreasuryAccess access, BillableMembers groups, NoticeAudiences people,
                   PaymentManagementJdbc payments) {
        this.db = db;
        this.book = book;
        this.settings = settings;
        this.access = access;
        this.groups = groups;
        this.people = people;
        this.payments = payments;
    }

    @Override
    public List<Form> list() {
        access.manage();
        record Raw(List<OrderBook.FormRow> forms, List<OrderBook.OrderRow> orders) {
        }
        Raw r = db.tx().readOnly(() -> {
            List<OrderBook.FormRow> forms = book.forms();
            return new Raw(forms, book.orders(forms.stream().map(OrderBook.FormRow::id).toList()));
        });
        return views(r.forms(), r.orders());
    }

    @Override
    public Detail detail(UUID id) {
        access.manage();
        record Raw(OrderBook.FormRow form, List<OrderBook.OrderRow> orders) {
        }
        Raw r = db.tx().readOnly(() -> new Raw(book.form(id).orElseThrow(TreasuryAccess::notFound), book.orders(List.of(id))));
        return new Detail(views(List.of(r.form()), r.orders()).getFirst(), OrderBook.units(r.orders(), r.form().items()));
    }

    private List<Form> views(List<OrderBook.FormRow> forms, List<OrderBook.OrderRow> orders) {
        LocalDate today = access.today();
        Map<UUID, Families.Section> sections = people.sections(forms.stream().flatMap(f -> f.sections().stream()).collect(Collectors.toSet()));
        Map<UUID, String> rounds = groups.roundNames(forms.stream().map(OrderBook.FormRow::round).collect(Collectors.toSet()));
        Map<UUID, List<OrderBook.OrderRow>> of = orders.stream().filter(o -> !CANCELLED.equals(o.status())).collect(Collectors.groupingBy(OrderBook.OrderRow::form));
        return forms.stream().map(f -> {
            List<OrderBook.OrderRow> its = of.getOrDefault(f.id(), List.of());
            return new Form(f.id(), f.version(), f.title(), f.description(), f.allSections(),
                    f.sections().stream().map(sections::get).filter(Objects::nonNull).map(PaymentManagementJdbc::section).toList(),
                    rounds.getOrDefault(f.round(), ""), f.orderBy(), f.payBy(), f.items(), f.status(), f.open(today), its.size(),
                    (int) its.stream().filter(o -> DELIVERED.equals(o.status())).count(),
                    its.stream().filter(o -> !Payments.CANCELLED.equals(o.paymentStatus())).mapToLong(OrderBook.OrderRow::totalCents).sum(),
                    its.stream().filter(o -> Payments.PAID.equals(o.paymentStatus())).mapToLong(OrderBook.OrderRow::totalCents).sum(), f.createdAt());
        }).toList();
    }

    @Override
    public Detail create(UUID id, Content content) {
        UUID account = access.manage();
        if (id == null) {
            throw TreasuryAccess.invalid("id");
        }
        Content c = OrderRules.checked(content);
        if (!db.tx().readOnly(() -> known(id, c))) {
            OrderRules.inTime(c, null, null, access.today());
            exist(c.sectionIds());
            UUID round = groups.openRound().orElseThrow(PaymentManagementJdbc::noOpenRound).id();
            db.tx().inGroup(() -> {
                settings.required();
                if (!book.create(id, round, c, account) && !known(id, c)) {
                    throw new BusinessError("conflict", 409); // The id exists in another group.
                }
                return null;
            });
        }
        return detail(id);
    }

    private boolean known(UUID id, Content c) {
        return book.form(id).map(f -> {
            if (!f.title().equals(c.title()) || !f.items().equals(c.items()) || !f.orderBy().equals(c.orderBy()) || !f.payBy().equals(c.payBy())
                    || !Set.copyOf(f.sections()).equals(Set.copyOf(c.sectionIds()))) {
                throw new BusinessError("conflict", 409);
            }
            return true;
        }).orElse(false);
    }

    private void exist(List<UUID> sections) {
        if (people.sections(sections).size() != sections.size()) {
            throw TreasuryAccess.invalid("sectionIds");
        }
    }

    @Override
    public Detail change(UUID id, long version, Content content) {
        access.manage();
        Content c = OrderRules.checked(content);
        LocalDate today = access.today();
        exist(c.sectionIds());
        db.tx().inGroup(() -> {
            OrderBook.FormRow f = book.lockForm(id, true).orElseThrow(TreasuryAccess::notFound);
            if (f.version() != version) {
                throw new BusinessError("order-form-changed", 409);
            }
            if (!ACTIVE.equals(f.status())) {
                throw closed();
            }
            OrderRules.inTime(c, f.orderBy(), f.payBy(), today);
            book.change(f, c);
            return null;
        });
        return detail(id);
    }

    static BusinessError closed() {
        return new BusinessError("order-form-closed", 409);
    }

    @Override
    public Detail close(UUID id, Cancel cancel) {
        UUID account = access.manage();
        db.tx().inGroup(() -> {
            book.lockForm(id, true).orElseThrow(TreasuryAccess::notFound);
            book.close(id, account);
            if (cancel != Cancel.NONE) {
                book.lockOrders(id).stream().filter(o -> PLACED.equals(o.status()))
                        .filter(o -> cancel == Cancel.ALL || Payments.PENDING.equals(o.paymentStatus()) || Payments.REJECTED.equals(o.paymentStatus()))
                        .forEach(o -> book.cancel(o, PaymentBook.Actor.kraal(account)));
            }
            return null;
        });
        return detail(id);
    }

    @Override
    public List<MemberOrder> orders(UUID form) {
        access.manage();
        return read(form);
    }

    private List<MemberOrder> read(UUID form) {
        LocalDate today = access.today();
        List<OrderBook.OrderRow> rows = db.tx().readOnly(() -> {
            book.form(form).orElseThrow(TreasuryAccess::notFound);
            return book.orders(List.of(form));
        });
        Map<UUID, PaymentManagement.Member> members = new HashMap<>(payments.members(rows.stream().map(OrderBook.OrderRow::member).collect(Collectors.toSet())));
        Collator byName = Collator.getInstance(Locale.of("es"));
        return rows.stream().map(o -> new MemberOrder(o.id(), members.get(o.member()), o.lines(), o.totalCents(), o.status(), o.payment(), o.paymentStatus(),
                        PaymentStateMachine.toPay(o.paymentStatus()) && o.dueDate().isBefore(today), o.placedAt(), o.deliveredAt()))
                .sorted(Comparator.comparing((MemberOrder o) -> CANCELLED.equals(o.status()))
                        .thenComparing(o -> o.member().surnames() + " " + o.member().name(), byName).thenComparing(MemberOrder::placedAt)).toList();
    }

    @Override
    public List<MemberOrder> cancel(UUID order) {
        UUID account = access.manage();
        UUID form = db.tx().inGroup(() -> {
            OrderBook.OrderRow o = book.lockOrder(order).orElseThrow(TreasuryAccess::notFound);
            if (!CANCELLED.equals(o.status())) {
                book.cancel(o, PaymentBook.Actor.kraal(account));
            }
            return o.form();
        });
        return read(form);
    }

    @Override
    public List<MemberOrder> deliver(UUID form, Set<UUID> orders, boolean delivered) {
        UUID account = access.manage();
        if (orders.isEmpty() || orders.size() > MAX_AT_ONCE) {
            throw TreasuryAccess.invalid("orderIds");
        }
        db.tx().inGroup(() -> {
            List<OrderBook.OrderRow> rows = book.lockOrders(form).stream().filter(o -> orders.contains(o.id())).toList();
            if (rows.size() != orders.size()) {
                throw TreasuryAccess.notFound();
            }
            rows.forEach(o -> book.deliver(o, delivered, account));
            return null;
        });
        return read(form);
    }
}
