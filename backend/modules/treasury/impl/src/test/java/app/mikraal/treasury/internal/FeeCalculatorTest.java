package app.mikraal.treasury.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class FeeCalculatorTest {

    @Test
    void the_parts_always_add_up_to_the_total() {
        assertThat(FeeCalculator.split(10000, 3)).containsExactly(3334, 3333, 3333);
        assertThat(FeeCalculator.split(3, 5)).containsExactly(1, 1, 1, 0, 0);
        for (int total = 100; total < 40000; total += 137) {
            for (int parts = 1; parts <= 12; parts++) {
                for (int percent : new int[] {0, 7, 10, 33, 90}) {
                    List<FeeCalculator.Part> r = FeeCalculator.parts(total, percent, parts);
                    assertThat(r).hasSize(parts);
                    assertThat(r.stream().mapToInt(FeeCalculator.Part::baseCents).sum()).isEqualTo(total);
                    int off = r.stream().mapToInt(FeeCalculator.Part::discountCents).sum();
                    assertThat(Math.abs(off * 100L - (long) total * percent)).isLessThanOrEqualTo(50);
                    assertThat(r).allSatisfy(p -> assertThat(p.discountCents()).isNotNegative());
                }
            }
        }
    }

    @Test
    void the_discount_depends_on_how_many_siblings_are_in_the_group() {
        assertThat(FeeCalculator.percent(0, 10, 20)).isZero();
        assertThat(FeeCalculator.percent(1, 10, 20)).isEqualTo(10);
        assertThat(FeeCalculator.percent(2, 10, 20)).isEqualTo(20);
        assertThat(FeeCalculator.percent(5, 10, 20)).isEqualTo(20);
    }
}
