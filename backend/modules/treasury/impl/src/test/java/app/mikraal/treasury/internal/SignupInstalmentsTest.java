package app.mikraal.treasury.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import app.mikraal.activities.api.Activities.Instalment;
import app.mikraal.activities.api.ActivityCharges;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

class SignupInstalmentsTest {

    private static final LocalDate DAY = LocalDate.of(2027, 1, 1);

    private static List<Instalment> plan(int... cents) {
        return IntStream.range(0, cents.length).mapToObj(i -> new Instalment(DAY.plusDays(i), cents[i])).toList();
    }

    private static List<String> open(List<Instalment> plan, Map<Integer, Integer> fixed) {
        return SignupInstalments.open(plan, fixed, List.of()).stream().map(p -> p.position() + ":" + p.amountCents()).toList();
    }

    @Test
    void with_nothing_paid_it_is_what_the_activity_says() {
        assertThat(open(plan(10000, 19000), Map.of())).containsExactly("1:10000", "2:19000");
    }

    @Test
    void the_difference_goes_to_the_last_ones() {
        assertThat(open(plan(11000, 9000, 10000), Map.of(1, 10000))).containsExactly("2:9000", "3:11000");
        assertThat(open(plan(5000, 9000, 10000), Map.of(1, 16000))).containsExactly("2:8000");
        assertThat(open(plan(5000, 5000), Map.of(1, 20000))).as("they already paid more").isEmpty();
    }

    @Test
    void a_part_that_is_no_longer_in_the_plan_still_counts() {
        assertThat(open(plan(30000), Map.of(2, 10000))).containsExactly("1:20000");
    }

    @Test
    void with_fewer_parts_what_was_still_owed_is_not_lost() {
        assertThat(SignupInstalments.open(plan(30000), Map.of(1, 10000), Set.of(3, 2))).extracting(SignupInstalments.Part::position,
                SignupInstalments.Part::amountCents).containsExactly(tuple(2, 20000));
        assertThat(SignupInstalments.open(plan(30000), Map.of(1, 30000), Set.of(2))).isEmpty();
    }

    @Test
    void what_passed_is_added_to_the_next_one() {
        assertThat(ActivityCharges.owedFrom(plan(1, 2, 4), DAY.plusDays(1))).extracting(Instalment::amountCents).containsExactly(3, 4);
        assertThat(ActivityCharges.owedFrom(plan(1, 2, 4), DAY.plusDays(2))).extracting(Instalment::amountCents).containsExactly(7);
        assertThat(ActivityCharges.owedFrom(plan(1, 2), DAY.plusDays(2))).isEmpty();
    }
}
