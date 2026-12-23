package app.mikraal.groups.internal;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.groups.api.Rounds;
import app.mikraal.groups.internal.RenewalRules.Placement;
import app.mikraal.groups.internal.RenewalRules.SectionAges;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Package 10: the section of the new round and the families, without a database. Made-up values. */
class RenewalRulesTest {

    static final SectionAges SQUIRRELS = section("squirrels", 4, 5);
    static final SectionAges BEAVERS = section("beavers", 6, 7);
    static final SectionAges CUBS = section("cubs", 8, 11);
    static final SectionAges TROOP = section("troop", 12, 14);
    static final SectionAges VENTURES = section("ventures", 15, 16);
    static final SectionAges ROVERS = section("rovers", 17, 21);
    static final List<SectionAges> SIX = List.of(ROVERS, SQUIRRELS, TROOP, BEAVERS, VENTURES, CUBS);

    static SectionAges section(String type, int min, int max) {
        return new SectionAges(UUID.randomUUID(), type, type, min, max);
    }

    static Placement place(SectionAges current, int birthYear, int roundStartYear, boolean stays) {
        return RenewalRules.place(SIX, current, RenewalRules.roundAge(roundStartYear, birthYear), stays);
    }

    @Test
    void born_in_2017_is_cubs_until_2028_29_and_troop_in_2029_30() {
        // The package's example: cubs in 2026–27 (9), still cubs in 2028–29 (11), troop in 2029–30 (12).
        assertThat(RenewalRules.roundAge(2026, 2017)).isEqualTo(9);
        assertThat(place(null, 2017, 2026, false).to()).isEqualTo(CUBS);
        assertThat(place(CUBS, 2017, 2027, false).to()).isEqualTo(CUBS);
        assertThat(place(CUBS, 2017, 2028, false)).isEqualTo(new Placement(CUBS, Rounds.RENEWS));
        assertThat(place(CUBS, 2017, 2029, false)).isEqualTo(new Placement(TROOP, Rounds.RENEWS));
    }

    @Test
    void staying_keeps_the_current_section_and_nobody_goes_back() {
        assertThat(place(CUBS, 2017, 2029, true)).isEqualTo(new Placement(CUBS, Rounds.RENEWS));
        // Someone who moved up early is not sent back to the section of their age.
        assertThat(place(TROOP, 2018, 2029, false)).isEqualTo(new Placement(TROOP, Rounds.RENEWS));
    }

    @Test
    void older_than_the_rovers_is_out_even_if_marked_to_stay() {
        assertThat(place(ROVERS, 2005, 2026, false)).isEqualTo(new Placement(ROVERS, Rounds.RENEWS));
        assertThat(place(ROVERS, 2005, 2027, false)).isEqualTo(new Placement(null, Rounds.OVER_AGE));
        assertThat(place(ROVERS, 2005, 2027, true)).isEqualTo(new Placement(null, Rounds.OVER_AGE));
    }

    @Test
    void an_age_no_section_covers_is_out_unless_marked_to_stay() {
        List<SectionAges> withGap = List.of(CUBS, VENTURES, ROVERS);
        assertThat(RenewalRules.place(withGap, CUBS, 13, false)).isEqualTo(new Placement(null, Rounds.NO_SECTION));
        assertThat(RenewalRules.place(withGap, CUBS, 13, true)).isEqualTo(new Placement(CUBS, Rounds.RENEWS));
        assertThat(RenewalRules.place(List.of(), CUBS, 9, false).outcome()).isEqualTo(Rounds.OVER_AGE);
    }

    @Test
    void members_sharing_a_guardian_are_one_family() {
        UUID a = UUID.randomUUID();
        UUID b = UUID.randomUUID();
        UUID c = UUID.randomUUID();
        UUID d = UUID.randomUUID();
        UUID e = UUID.randomUUID();
        UUID mother = UUID.randomUUID();
        UUID father = UUID.randomUUID();
        UUID stepfather = UUID.randomUUID();
        UUID other = UUID.randomUUID();
        // a and b siblings (mother, father); c a half-sibling of b through the father, with a stepfather; d alone with
        // another guardian; e without guardians (an adult holder).
        Map<UUID, Set<UUID>> guardians = Map.of(a, Set.of(mother, father), b, Set.of(mother, father),
                c, Set.of(father, stepfather), d, Set.of(other));
        assertThat(RenewalRules.families(List.of(a, b, c, d, e), guardians)).isEqualTo(3);
        assertThat(RenewalRules.families(List.of(a, d), guardians)).isEqualTo(2);
        assertThat(RenewalRules.families(List.of(), guardians)).isZero();
    }
}
