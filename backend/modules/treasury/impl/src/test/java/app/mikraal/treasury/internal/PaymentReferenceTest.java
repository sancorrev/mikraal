package app.mikraal.treasury.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.Random;
import java.util.Set;
import org.junit.jupiter.api.Test;

class PaymentReferenceTest {

    private final Random random = new Random(7);

    @Test
    void it_reads_well_and_has_no_characters_that_look_alike() {
        Set<String> all = new HashSet<>();
        for (int i = 0; i < 2000; i++) {
            String r = PaymentReference.create("Navidad en la sierra", 2026, random);
            assertThat(r).matches("NAV26-[A-HJ-NP-Z2-9]{3}-[A-HJ-NP-Z2-9]{3}").doesNotContain(" ");
            assertThat(PaymentReference.valid(r)).isTrue();
            all.add(r);
        }
        assertThat(all).hasSizeGreaterThan(1995);
    }

    @Test
    void whatever_the_title_and_the_year() {
        assertThat(PaymentReference.create("Órbita única", 2027, random)).startsWith("RBT27-");
        assertThat(PaymentReference.create("¡100 €!", 2027, random)).startsWith("XXX27-");
        assertThat(PaymentReference.create("Cuota", 2030, random)).as("0 looks like O").matches("CUT-.{3}-.{3}");
    }

    @Test
    void a_wrong_character_is_noticed() {
        String r = PaymentReference.create("Cuota", 2026, random);
        for (int i = 0; i < r.length(); i++) {
            for (char c : PaymentReference.ALPHABET.toCharArray()) {
                if (r.charAt(i) != '-' && r.charAt(i) != c) {
                    assertThat(PaymentReference.valid(r.substring(0, i) + c + r.substring(i + 1))).isFalse();
                }
            }
        }
    }
}
