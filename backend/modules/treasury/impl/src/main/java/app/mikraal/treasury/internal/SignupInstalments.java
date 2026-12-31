package app.mikraal.treasury.internal;

import app.mikraal.activities.api.Activities;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * Package 15. The arithmetic of an activity paid in parts. What the family already transferred, or the treasury decided not to
 * ask for, stays as it is; the rest takes what the activity says now, and between all of them they add up to its price.
 */
final class SignupInstalments {

    record Part(int position, LocalDate dueDate, int amountCents) {
    }

    private SignupInstalments() {
    }

    /**
     * What is still asked for, soonest first.
     *
     * @param plan    the parts as the activity has them now
     * @param fixed   the cents of those that no longer change, by their position
     * @param waiting the positions of those asked for that can still change
     */
    static List<Part> open(List<Activities.Instalment> plan, Map<Integer, Integer> fixed, Collection<Integer> waiting) {
        List<Part> r = new ArrayList<>();
        for (int i = plan.size(); i > 0; i--) {
            if (!fixed.containsKey(i)) {
                r.add(new Part(i, plan.get(i - 1).dueDate(), plan.get(i - 1).amountCents()));
            }
        }
        // The difference goes to the last ones: nobody is asked for more, and sooner, than what the next part says.
        int left = plan.stream().mapToInt(Activities.Instalment::amountCents).sum() - fixed.values().stream().mapToInt(Integer::intValue).sum();
        if (r.isEmpty() && !waiting.isEmpty()) {
            r.add(new Part(Collections.min(waiting), plan.getLast().dueDate(), 0)); // There are fewer parts now, and they still owe something.
        }
        int difference = left - r.stream().mapToInt(Part::amountCents).sum();
        for (int i = 0; i < r.size() && difference != 0; i++) {
            Part p = r.get(i);
            int cents = Math.max(0, p.amountCents() + difference);
            difference -= cents - p.amountCents();
            r.set(i, new Part(p.position(), p.dueDate(), cents));
        }
        r.removeIf(p -> p.amountCents() == 0);
        Collections.reverse(r);
        return r;
    }
}
