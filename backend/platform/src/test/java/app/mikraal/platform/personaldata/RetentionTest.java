package app.mikraal.platform.personaldata;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

import app.mikraal.platform.personaldata.Retention.Category;
import org.junit.jupiter.api.Test;

class RetentionTest {

    static Map<String, String> terms() {
        Map<String, String> r = new HashMap<>();
        for (Category c : Category.values()) {
            r.put(c.key() + ".keep", "5-rounds");
            r.put(c.key() + ".on-erasure", c == Category.SIGNATURES || c == Category.PAYMENTS || c == Category.AUDIT ? "keep" : "erase");
        }
        r.put("payments.keep", "6-years");
        return r;
    }

    @Test
    void rounds_count_from_the_end_of_the_round_and_years_from_the_last_day() {
        Retention r = Retention.read(terms()::get);
        LocalDate last = LocalDate.of(2027, 1, 15);
        LocalDate round = LocalDate.of(2027, 8, 31);
        assertThat(r.of(Category.HEALTH).until(last, round)).isEqualTo(LocalDate.of(2032, 8, 31));
        assertThat(r.of(Category.PAYMENTS).until(last, round)).isEqualTo(LocalDate.of(2033, 1, 15));
        // Somebody has to be identifiable as long as anything of theirs is kept.
        assertThat(r.identityUntil(last, round)).isEqualTo(LocalDate.of(2033, 1, 15));
        assertThat(r.of(Category.HEALTH).until(last, null)).isEqualTo(LocalDate.of(2032, 1, 15));
    }

    @Test
    void a_missing_or_wrong_term_or_one_that_cannot_be_followed_stops_the_start() {
        for (Map.Entry<String, String> wrong : Map.of("health.keep", "forever", "documents.on-erasure", "maybe",
                "audit.on-erasure", "erase", "payments.on-erasure", "erase", "profile.on-erasure", "keep").entrySet()) {
            Map<String, String> t = terms();
            t.put(wrong.getKey(), wrong.getValue());
            assertThatThrownBy(() -> Retention.read(t::get)).as(wrong.toString()).isInstanceOf(IllegalStateException.class);
        }
        Map<String, String> t = terms();
        t.remove("activities.keep");
        assertThatThrownBy(() -> Retention.read(t::get)).hasMessageContaining("activities.keep");
    }
}
