package app.mikraal.treasury.internal;

import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.FamilyOrders;
import app.mikraal.treasury.api.OrderForms;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Package 15. What a form can say and what an order costs. No database. */
final class OrderRules {

    static final int MAX_CENTS = 1_000_000;
    private static final int MAX_DESCRIPTION = 1000;
    private static final int MAX_ITEMS = 30;
    private static final int MAX_NAME = 80;
    private static final int MAX_SIZES = 20;
    private static final int MAX_SIZE = 20;
    private static final int MAX_LINES = 50;
    private static final int MAX_QUANTITY = 20;

    private OrderRules() {
    }

    /** Clean, or everything that is wrong at once. The days are checked by {@link #inTime}. */
    static OrderForms.Content checked(OrderForms.Content c) {
        List<String> wrong = new ArrayList<>();
        String title = text(c.title(), 100, false);
        if (title == null) {
            wrong.add("title");
        }
        String description = c.description() == null || c.description().isBlank() ? null : text(c.description(), MAX_DESCRIPTION, true);
        if (description == null && c.description() != null && !c.description().isBlank()) {
            wrong.add("description");
        }
        List<UUID> sections = c.sectionIds() == null ? List.of() : c.sectionIds();
        if (sections.stream().anyMatch(Objects::isNull) || c.allSections() != sections.isEmpty() || Set.copyOf(sections).size() != sections.size()) {
            wrong.add("sectionIds");
        }
        if (c.orderBy() == null) {
            wrong.add("orderBy");
        }
        if (c.payBy() == null || (c.orderBy() != null && c.payBy().isBefore(c.orderBy()))) {
            wrong.add("payBy");
        }
        List<OrderForms.Item> items = c.items() == null ? List.of() : c.items().stream().map(OrderRules::item).toList();
        if (items.isEmpty() || items.size() > MAX_ITEMS || items.stream().anyMatch(Objects::isNull)
                || items.stream().map(OrderForms.Item::id).distinct().count() != items.size()
                || items.stream().map(i -> i.name().toLowerCase(Locale.ROOT)).distinct().count() != items.size()) {
            wrong.add("items");
        }
        if (!wrong.isEmpty()) {
            throw TreasuryAccess.invalid(wrong.toArray(String[]::new));
        }
        return new OrderForms.Content(title, description, c.allSections(), sections, c.orderBy(), c.payBy(), items);
    }

    private static String text(String of, int max, boolean lines) {
        String t = of == null ? "" : of.strip();
        return t.isEmpty() || t.length() > max || t.chars().anyMatch(ch -> Character.isISOControl(ch) && !(lines && ch == '\n')) ? null : t;
    }

    /** Null if there is something wrong with it. */
    private static OrderForms.Item item(OrderForms.Item i) {
        if (i == null || i.id() == null || i.priceCents() < 1 || i.priceCents() > MAX_CENTS) {
            return null;
        }
        String name = text(i.name(), MAX_NAME, false);
        List<String> sizes = i.sizes() == null ? List.of() : i.sizes().stream().map(s -> text(s, MAX_SIZE, false)).toList();
        return name == null || sizes.stream().anyMatch(Objects::isNull) || sizes.size() > MAX_SIZES || new HashSet<>(sizes).size() != sizes.size() ? null
                : new OrderForms.Item(i.id(), name, i.priceCents(), sizes);
    }

    /** From today on. A day that passed and is not being changed can stay. */
    static void inTime(OrderForms.Content c, LocalDate orderBefore, LocalDate payBefore, LocalDate today) {
        if (!c.orderBy().equals(orderBefore)) {
            PaymentManagementJdbc.dueDate(c.orderBy(), today, "orderBy");
        }
        if (!c.payBy().equals(payBefore)) {
            PaymentManagementJdbc.dueDate(c.payBy(), today, "payBy");
        }
    }

    /**
     * What is ordered, with its price.
     *
     * @param had what the order already had: those items keep their price
     */
    static List<OrderForms.Line> lines(List<FamilyOrders.Choice> choices, List<OrderForms.Item> offered, List<OrderForms.Line> had, int seenCents) {
        if (choices == null || choices.isEmpty() || choices.size() > MAX_LINES || choices.stream().anyMatch(Objects::isNull)
                || choices.stream().anyMatch(c -> c.itemId() == null || c.quantity() < 1 || c.quantity() > MAX_QUANTITY)
                || choices.stream().map(c -> Map.entry(c.itemId(), size(c.size()))).distinct().count() != choices.size()) {
            throw TreasuryAccess.invalid("lines");
        }
        Map<UUID, OrderForms.Item> items = offered.stream().collect(Collectors.toMap(OrderForms.Item::id, Function.identity()));
        Map<UUID, Integer> prices = had.stream().collect(Collectors.toMap(OrderForms.Line::itemId, OrderForms.Line::priceCents, (a, b) -> a));
        List<OrderForms.Line> r = new ArrayList<>();
        for (FamilyOrders.Choice c : choices) {
            OrderForms.Item i = items.get(c.itemId());
            String size = size(c.size());
            OrderForms.Line kept = had.stream().filter(l -> l.itemId().equals(c.itemId()) && size(l.size()).equals(size)).findFirst().orElse(null);
            if (kept == null && (i == null || !(i.sizes().isEmpty() ? size.isEmpty() : i.sizes().contains(size)))) {
                throw changed();
            }
            r.add(new OrderForms.Line(c.itemId(), i == null ? kept.name() : i.name(), size.isEmpty() ? null : size, c.quantity(),
                    prices.getOrDefault(c.itemId(), i == null ? 0 : i.priceCents())));
        }
        if (total(r) != seenCents) {
            throw changed();
        }
        if (seenCents > MAX_CENTS) {
            throw TreasuryAccess.invalid("lines");
        }
        return r;
    }

    static long total(List<OrderForms.Line> lines) {
        return lines.stream().mapToLong(l -> (long) l.quantity() * l.priceCents()).sum();
    }

    static String size(String of) {
        return of == null ? "" : of;
    }

    private static BusinessError changed() {
        return new BusinessError("order-form-changed", 409);
    }
}
