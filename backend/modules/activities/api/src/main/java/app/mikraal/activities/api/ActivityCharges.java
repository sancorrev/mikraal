package app.mikraal.activities.api;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Package 13. What the treasury module needs to know of an activity to ask for its price. A query between modules, for its
 * consumers of events: nothing here is of another group (RLS).
 */
public interface ActivityCharges {

    /** Someone who goes: whoever waits or has not signed owes nothing. */
    record Signup(UUID id, UUID memberId) {
    }

    /**
     * @param instalments the parts it can be paid in, soonest first; empty if it is paid at once
     * @param signupUntil the last day to sign up; {@code null} if it has none
     */
    record Charge(UUID activityId, String title, int priceCents, List<Activities.Instalment> instalments, LocalDate signupUntil, LocalDate startDate, List<Signup> accepted) {
    }

    /**
     * What is owed by someone who comes in on a day: the same as the rest, with the parts whose day passed added to the next one.
     * Empty if all of them passed.
     */
    static List<Activities.Instalment> owedFrom(List<Activities.Instalment> instalments, LocalDate day) {
        List<Activities.Instalment> r = new ArrayList<>();
        int late = 0;
        for (Activities.Instalment i : instalments) {
            if (i.dueDate().isBefore(day)) {
                late += i.amountCents();
            } else {
                r.add(new Activities.Instalment(i.dueDate(), i.amountCents() + late));
                late = 0;
            }
        }
        return r;
    }

    /** Empty if it does not take sign-ups or is no longer on. */
    Optional<Charge> charge(UUID activityId);
}
