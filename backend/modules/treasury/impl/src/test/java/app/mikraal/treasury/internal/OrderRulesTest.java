package app.mikraal.treasury.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.FamilyOrders.Choice;
import app.mikraal.treasury.api.OrderForms;
import app.mikraal.treasury.api.OrderForms.Item;
import app.mikraal.treasury.api.OrderForms.Line;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class OrderRulesTest {

    private static final LocalDate DAY = LocalDate.of(2027, 2, 10);
    private final Item hoodie = new Item(UUID.randomUUID(), "Polar", 2500, List.of("S", "M"));
    private final Item scarf = new Item(UUID.randomUUID(), "Pañoleta", 600, List.of());

    private static OrderForms.Content content(String title, LocalDate pay, List<Item> items) {
        return new OrderForms.Content(title, " ", true, List.of(), DAY, pay, items);
    }

    private static Object fields(Runnable r) {
        try {
            r.run();
            return List.of();
        } catch (BusinessError e) {
            return e.details().get("fields");
        }
    }

    @Test
    void a_form_says_everything_that_is_wrong_at_once() {
        assertThat(OrderRules.checked(content(" Uniforme ", DAY, List.of(hoodie, scarf))).title()).isEqualTo("Uniforme");
        assertThat(OrderRules.checked(content("Uniforme", DAY, List.of(hoodie))).description()).isNull();
        assertThat(fields(() -> OrderRules.checked(content("", DAY.minusDays(1), List.of())))).isEqualTo(List.of("title", "payBy", "items"));
        for (Item wrong : List.of(new Item(scarf.id(), "Otro", 600, List.of()), new Item(UUID.randomUUID(), "pañoleta", 600, List.of()),
                new Item(UUID.randomUUID(), "Gratis", 0, List.of()), new Item(UUID.randomUUID(), "Camisa", 1, List.of("S", "S")),
                new Item(null, "Camisa", 1, List.of()), new Item(UUID.randomUUID(), "Camisa", 1, List.of(" ")))) {
            assertThat(fields(() -> OrderRules.checked(content("Uniforme", DAY, List.of(scarf, wrong))))).as(wrong.toString()).isEqualTo(List.of("items"));
        }
    }

    @Test
    void an_order_costs_what_the_family_saw() {
        List<Line> lines = OrderRules.lines(List.of(new Choice(hoodie.id(), "M", 2), new Choice(scarf.id(), null, 1)), List.of(hoodie, scarf), List.of(), 5600);
        assertThat(lines).containsExactly(new Line(hoodie.id(), "Polar", "M", 2, 2500), new Line(scarf.id(), "Pañoleta", null, 1, 600));
        for (Choice c : List.of(new Choice(hoodie.id(), "XL", 1), new Choice(hoodie.id(), null, 1), new Choice(scarf.id(), "M", 1),
                new Choice(UUID.randomUUID(), null, 1), new Choice(scarf.id(), null, 2))) {
            assertThatThrownBy(() -> OrderRules.lines(List.of(c), List.of(hoodie, scarf), List.of(), 600)).as(c.toString())
                    .isInstanceOfSatisfying(BusinessError.class, e -> assertThat(e.code()).isEqualTo("order-form-changed"));
        }
        Choice one = new Choice(scarf.id(), null, 1);
        assertThat(fields(() -> OrderRules.lines(List.of(one, one), List.of(scarf), List.of(), 1200))).isEqualTo(List.of("lines"));
        assertThat(fields(() -> OrderRules.lines(List.of(new Choice(scarf.id(), null, 21)), List.of(scarf), List.of(), 12600))).isEqualTo(List.of("lines"));
        assertThat(fields(() -> OrderRules.lines(List.of(), List.of(scarf), List.of(), 0))).isEqualTo(List.of("lines"));
    }

    @Test
    void what_was_already_ordered_keeps_its_price_and_can_stay() {
        List<Line> had = List.of(new Line(hoodie.id(), "Polar", "M", 1, 2000));
        // Dearer now, and that item is ordered in another size too: the price of the day it was ordered.
        assertThat(OrderRules.total(OrderRules.lines(List.of(new Choice(hoodie.id(), "M", 1), new Choice(hoodie.id(), "S", 1)), List.of(hoodie), had, 4000)))
                .isEqualTo(4000);
        // No longer offered: it can stay, but not in another size.
        assertThat(OrderRules.lines(List.of(new Choice(hoodie.id(), "M", 2)), List.of(scarf), had, 4000)).hasSize(1);
        assertThatThrownBy(() -> OrderRules.lines(List.of(new Choice(hoodie.id(), "S", 1)), List.of(scarf), had, 2000)).isInstanceOf(BusinessError.class);
    }

    @Test
    void an_order_goes_only_where_it_can() {
        OrderStateMachine.check("placed", "delivered");
        OrderStateMachine.check("delivered", "placed");
        OrderStateMachine.check("placed", "cancelled");
        assertThatThrownBy(() -> OrderStateMachine.check("delivered", "cancelled")).isInstanceOf(BusinessError.class);
        assertThatThrownBy(() -> OrderStateMachine.check("cancelled", "placed")).isInstanceOf(BusinessError.class);
    }
}
