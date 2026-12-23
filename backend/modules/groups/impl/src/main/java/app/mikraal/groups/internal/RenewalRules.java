package app.mikraal.groups.internal;

import app.mikraal.groups.api.Rounds;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Package 10. The rules of the renewal that need no database: the section a current member goes to in a new round,
 * and how many families a set of members makes.
 *
 * <p>The round age is the one of package 04 (S45): start year of the round minus birth year. The new section is the
 * one that covers it, except that nobody goes back to a younger section than the one they are in, and whoever the
 * coordination marks as staying keeps their section. Whoever is older than the oldest section is out of the renewal
 * even if marked as staying; so is whoever no section covers, unless marked as staying.
 */
final class RenewalRules {

    record SectionAges(UUID id, String type, String name, int minAge, int maxAge) {
    }

    /** @param to null when the member is out of the renewal */
    record Placement(SectionAges to, String outcome) {
    }

    private RenewalRules() {
    }

    static int roundAge(int roundStartYear, int birthYear) {
        return roundStartYear - birthYear;
    }

    static Placement place(List<SectionAges> sections, SectionAges current, int roundAge, boolean stays) {
        if (sections.isEmpty() || roundAge > sections.stream().mapToInt(SectionAges::maxAge).max().orElseThrow()) {
            return new Placement(null, Rounds.OVER_AGE);
        }
        if (stays && current != null) {
            return new Placement(current, Rounds.RENEWS);
        }
        SectionAges byAge = sections.stream().sorted(Comparator.comparingInt(SectionAges::minAge))
                .filter(s -> s.minAge() <= roundAge && roundAge <= s.maxAge()).findFirst().orElse(null);
        if (byAge == null) {
            return new Placement(null, Rounds.NO_SECTION);
        }
        if (current != null && byAge.minAge() < current.minAge()) {
            return new Placement(current, Rounds.RENEWS);
        }
        return new Placement(byAge, Rounds.RENEWS);
    }

    /**
     * How many families the members make: two members are of the same family when they share a current guardian
     * (siblings, or step-siblings through one parent). A member without guardians is a family of their own.
     *
     * @param guardians member -> their current guardians
     */
    static int families(Collection<UUID> members, Map<UUID, ? extends Collection<UUID>> guardians) {
        Map<UUID, UUID> parent = new HashMap<>();
        members.forEach(m -> parent.put(m, m));
        Map<UUID, UUID> firstOfGuardian = new HashMap<>();
        for (UUID m : members) {
            Collection<UUID> of = guardians.get(m);
            for (UUID g : of == null ? List.<UUID>of() : of) {
                UUID other = firstOfGuardian.putIfAbsent(g, m);
                if (other != null) {
                    parent.put(find(parent, m), find(parent, other));
                }
            }
        }
        return (int) members.stream().map(m -> find(parent, m)).distinct().count();
    }

    private static UUID find(Map<UUID, UUID> parent, UUID x) {
        UUID r = x;
        while (!parent.get(r).equals(r)) {
            r = parent.get(r);
        }
        parent.put(x, r);
        return r;
    }
}
