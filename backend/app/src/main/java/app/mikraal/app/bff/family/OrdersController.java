package app.mikraal.app.bff.family;

import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.FamilyOrders;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Package 15. What the group lets families order, and what this one ordered. The rules and permissions are in the module. */
@RestController
class OrdersController {

    record FamilyOrderItem(UUID id, String name, int priceCents, List<String> sizes) {
    }

    record FamilyOrderLine(UUID itemId, String name, String size, int quantity, int priceCents) {
    }

    record FamilyOrder(UUID id, long version, List<FamilyOrderLine> lines, int totalCents, UUID paymentId, String paymentStatus, boolean canChange,
                       boolean delivered, Instant placedAt) {
    }

    record FamilyOrderMember(PaymentsController.PaymentMember member, FamilyOrder order) {
    }

    record FamilyOrderForm(UUID id, String title, String description, boolean open, LocalDate orderBy, LocalDate payBy, List<FamilyOrderItem> items,
                           List<FamilyOrderMember> members) {
    }

    record FamilyOrderForms(List<FamilyOrderForm> forms) {
    }

    record OrderChoice(UUID itemId, String size, Integer quantity) {
    }

    record NewOrder(UUID id, UUID memberId, List<OrderChoice> lines, Integer totalCents) {
    }

    record OrderChange(Long version, List<OrderChoice> lines, Integer totalCents) {
    }

    private final FamilyOrders orders;

    OrdersController(FamilyOrders orders) {
        this.orders = orders;
    }

    @GetMapping(path = "/v1/family/order-forms", produces = "application/json")
    FamilyOrderForms list() {
        return new FamilyOrderForms(RequestMemo.during(orders::forms).stream().map(OrdersController::view).toList());
    }

    @GetMapping(path = "/v1/family/order-forms/{id}", produces = "application/json")
    FamilyOrderForm detail(@PathVariable UUID id) {
        return view(RequestMemo.during(() -> orders.form(id)));
    }

    @PostMapping(path = "/v1/family/order-forms/{id}/orders", consumes = "application/json", produces = "application/json")
    FamilyOrderForm place(@PathVariable UUID id, @RequestBody NewOrder b) {
        require(b.id() == null ? "id" : null, b.memberId() == null ? "memberId" : null, lines(b.lines()), b.totalCents() == null ? "totalCents" : null);
        return view(orders.place(id, b.id(), b.memberId(), choices(b.lines()), b.totalCents()));
    }

    @PutMapping(path = "/v1/family/orders/{id}", consumes = "application/json", produces = "application/json")
    FamilyOrderForm change(@PathVariable UUID id, @RequestBody OrderChange b) {
        require(b.version() == null ? "version" : null, lines(b.lines()), b.totalCents() == null ? "totalCents" : null);
        return view(orders.change(id, b.version(), choices(b.lines()), b.totalCents()));
    }

    @PostMapping(path = "/v1/family/orders/{id}/cancel", produces = "application/json")
    FamilyOrderForm cancel(@PathVariable UUID id) {
        return view(orders.cancel(id));
    }

    private static String lines(List<OrderChoice> all) {
        return all == null || all.stream().anyMatch(l -> l == null || l.quantity() == null) ? "lines" : null;
    }

    private static void require(String... missing) {
        List<String> fields = Stream.of(missing).filter(Objects::nonNull).toList();
        if (!fields.isEmpty()) {
            throw new BusinessError("invalid-request", 400, Map.of("fields", fields));
        }
    }

    private static List<FamilyOrders.Choice> choices(List<OrderChoice> all) {
        return all.stream().map(l -> new FamilyOrders.Choice(l.itemId(), l.size(), l.quantity())).toList();
    }

    private static FamilyOrderForm view(FamilyOrders.Form f) {
        return new FamilyOrderForm(f.id(), f.title(), f.description(), f.open(), f.orderBy(), f.payBy(),
                f.items().stream().map(i -> new FamilyOrderItem(i.id(), i.name(), i.priceCents(), i.sizes())).toList(),
                f.members().stream().map(m -> new FamilyOrderMember(
                        new PaymentsController.PaymentMember(m.member().id(), m.member().name(), m.member().isMe()), view(m.order()))).toList());
    }

    private static FamilyOrder view(FamilyOrders.Order o) {
        return o == null ? null : new FamilyOrder(o.id(), o.version(),
                o.lines().stream().map(l -> new FamilyOrderLine(l.itemId(), l.name(), l.size(), l.quantity(), l.priceCents())).toList(), o.totalCents(),
                o.paymentId(), o.paymentStatus(), o.canChange(), o.delivered(), o.placedAt());
    }
}
