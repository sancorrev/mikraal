package app.mikraal.app.bff.kraal;

import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.OrderForms;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Package 15. What families can order, who ordered what and what was handed over. The rules and permissions are in the module. */
@RestController
class OrderFormsController {

    record KraalOrderItem(UUID id, String name, Integer priceCents, List<String> sizes) {
    }

    record NewOrderForm(UUID id, String title, String description, Boolean allSections, List<UUID> sectionIds, LocalDate orderBy, LocalDate payBy,
                        List<KraalOrderItem> items) {
    }

    record OrderFormChange(Long version, String title, String description, Boolean allSections, List<UUID> sectionIds, LocalDate orderBy, LocalDate payBy,
                           List<KraalOrderItem> items) {
    }

    record KraalOrderForm(UUID id, long version, String title, String description, boolean allSections, List<PaymentsController.PaymentSection> sections,
                          String roundName, LocalDate orderBy, LocalDate payBy, List<KraalOrderItem> items, String status, boolean open, int orders,
                          int delivered, long askedCents, long paidCents, Instant createdAt) {
    }

    record KraalOrderForms(List<KraalOrderForm> forms) {
    }

    record OrderedUnits(UUID itemId, String name, String size, int quantity, int paid) {
    }

    record KraalOrderFormDetail(KraalOrderForm form, List<OrderedUnits> units) {
    }

    record OrderFormClosing(String cancel) {
    }

    record KraalOrderLine(UUID itemId, String name, String size, int quantity, int priceCents) {
    }

    record KraalOrder(UUID id, PaymentsController.PayingMember member, List<KraalOrderLine> lines, int totalCents, String status, UUID paymentId,
                      String paymentStatus, boolean overdue, Instant placedAt, Instant deliveredAt) {
    }

    record KraalOrders(List<KraalOrder> orders) {
    }

    record OrderDelivery(List<UUID> orderIds, Boolean delivered) {
    }

    private static final Map<String, OrderForms.Cancel> CANCEL = Map.of("none", OrderForms.Cancel.NONE, "unpaid", OrderForms.Cancel.UNPAID,
            "all", OrderForms.Cancel.ALL);

    private final OrderForms forms;

    OrderFormsController(OrderForms forms) {
        this.forms = forms;
    }

    @GetMapping(path = "/v1/kraal/order-forms", produces = "application/json")
    KraalOrderForms list() {
        return new KraalOrderForms(forms.list().stream().map(OrderFormsController::view).toList());
    }

    @PostMapping(path = "/v1/kraal/order-forms", consumes = "application/json", produces = "application/json")
    KraalOrderFormDetail create(@RequestBody NewOrderForm b) {
        return view(forms.create(b.id(), content(b.title(), b.description(), b.allSections(), b.sectionIds(), b.orderBy(), b.payBy(), b.items())));
    }

    @GetMapping(path = "/v1/kraal/order-forms/{id}", produces = "application/json")
    KraalOrderFormDetail detail(@PathVariable UUID id) {
        return view(forms.detail(id));
    }

    @PutMapping(path = "/v1/kraal/order-forms/{id}", consumes = "application/json", produces = "application/json")
    KraalOrderFormDetail change(@PathVariable UUID id, @RequestBody OrderFormChange b) {
        if (b.version() == null) {
            throw invalid(List.of("version"));
        }
        return view(forms.change(id, b.version(), content(b.title(), b.description(), b.allSections(), b.sectionIds(), b.orderBy(), b.payBy(), b.items())));
    }

    @PostMapping(path = "/v1/kraal/order-forms/{id}/close", consumes = "application/json", produces = "application/json")
    KraalOrderFormDetail close(@PathVariable UUID id, @RequestBody OrderFormClosing b) {
        if (b.cancel() == null || !CANCEL.containsKey(b.cancel())) {
            throw invalid(List.of("cancel"));
        }
        return view(forms.close(id, CANCEL.get(b.cancel())));
    }

    @GetMapping(path = "/v1/kraal/order-forms/{id}/orders", produces = "application/json")
    KraalOrders orders(@PathVariable UUID id) {
        return views(forms.orders(id));
    }

    @PostMapping(path = "/v1/kraal/order-forms/{id}/deliveries", consumes = "application/json", produces = "application/json")
    KraalOrders deliver(@PathVariable UUID id, @RequestBody OrderDelivery b) {
        List<String> missing = Stream.of(b.orderIds() == null || b.orderIds().contains(null) ? "orderIds" : null, b.delivered() == null ? "delivered" : null)
                .filter(Objects::nonNull).toList();
        if (!missing.isEmpty()) {
            throw invalid(missing);
        }
        return views(forms.deliver(id, Set.copyOf(b.orderIds()), b.delivered()));
    }

    @PostMapping(path = "/v1/kraal/orders/{id}/cancel", produces = "application/json")
    KraalOrders cancel(@PathVariable UUID id) {
        return views(forms.cancel(id));
    }

    private static OrderForms.Content content(String title, String description, Boolean allSections, List<UUID> sectionIds, LocalDate orderBy, LocalDate payBy,
                                              List<KraalOrderItem> items) {
        List<String> missing = Stream.of(allSections == null ? "allSections" : null,
                items == null || items.stream().anyMatch(i -> i == null || i.priceCents() == null) ? "items" : null).filter(Objects::nonNull).toList();
        if (!missing.isEmpty()) {
            throw invalid(missing);
        }
        return new OrderForms.Content(title, description, allSections, sectionIds, orderBy, payBy,
                items.stream().map(i -> new OrderForms.Item(i.id(), i.name(), i.priceCents(), i.sizes())).toList());
    }

    private static BusinessError invalid(List<String> fields) {
        return new BusinessError("invalid-request", 400, Map.of("fields", fields));
    }

    private static KraalOrderFormDetail view(OrderForms.Detail d) {
        return new KraalOrderFormDetail(view(d.form()),
                d.units().stream().map(u -> new OrderedUnits(u.itemId(), u.name(), u.size(), u.quantity(), u.paid())).toList());
    }

    private static KraalOrderForm view(OrderForms.Form f) {
        return new KraalOrderForm(f.id(), f.version(), f.title(), f.description(), f.allSections(),
                f.sections().stream().map(PaymentsController::section).toList(), f.roundName(), f.orderBy(), f.payBy(),
                f.items().stream().map(i -> new KraalOrderItem(i.id(), i.name(), i.priceCents(), i.sizes())).toList(), f.status(), f.open(), f.orders(),
                f.delivered(), f.askedCents(), f.paidCents(), f.createdAt());
    }

    private static KraalOrders views(List<OrderForms.MemberOrder> all) {
        return new KraalOrders(all.stream().map(o -> new KraalOrder(o.id(), PaymentsController.member(o.member()),
                o.lines().stream().map(l -> new KraalOrderLine(l.itemId(), l.name(), l.size(), l.quantity(), l.priceCents())).toList(), o.totalCents(),
                o.status(), o.paymentId(), o.paymentStatus(), o.overdue(), o.placedAt(), o.deliveredAt())).toList());
    }
}
