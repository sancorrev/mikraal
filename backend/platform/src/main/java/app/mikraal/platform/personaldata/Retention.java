package app.mikraal.platform.personaldata;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;

/**
 * Package 14. How long each category of data is kept after leaving the group and what happens to it if the family asks for
 * the deletion. It comes from the configuration ({@code mikraal.privacy.retention}) because the exceptions to the general
 * rule are still to be validated by a professional (D6): changing a term is not changing code.
 */
public final class Retention {

    public enum Category {
        PROFILE(true, false), DOCUMENTS(true, true), HEALTH(true, true), SIGNATURES(false, true), PAYMENTS(false, true),
        ACTIVITIES(true, true), AUDIT(false, true);

        private final boolean canErase;
        private final boolean canKeep;

        Category(boolean canErase, boolean canKeep) {
            this.canErase = canErase;
            this.canKeep = canKeep;
        }

        public String key() {
            return name().toLowerCase(Locale.ROOT);
        }
    }

    public enum Unit { ROUNDS, YEARS }

    /** @param erase whether it is deleted when the family asks for it, or stays blocked until its term ends */
    public record Rule(Category category, int keepFor, Unit unit, boolean erase) {

        /** @param roundEnd the end of the round in which they leave */
        public LocalDate until(LocalDate lastDay, LocalDate roundEnd) {
            return unit == Unit.YEARS ? lastDay.plusYears(keepFor)
                    : (roundEnd == null || roundEnd.isBefore(lastDay) ? lastDay : roundEnd).plusYears(keepFor);
        }
    }

    private final Map<Category, Rule> rules;

    private Retention(Map<Category, Rule> rules) {
        this.rules = rules;
    }

    /**
     * {@code <category>.keep}: a number and its unit ({@code 5-rounds}, {@code 6-years}); {@code <category>.on-erasure}:
     * {@code erase} or {@code keep}. A category without its rule, or one the backend does not know how to follow, stops it
     * from starting: better than promising a family something that is not done.
     */
    public static Retention read(Function<String, String> property) {
        Map<Category, Rule> r = new EnumMap<>(Category.class);
        for (Category c : Category.values()) {
            String keep = required(property, c.key() + ".keep");
            String onErasure = required(property, c.key() + ".on-erasure");
            if (!keep.matches("[0-9]{1,2}-(rounds|years)") || !onErasure.matches("erase|keep")) {
                throw new IllegalStateException("Invalid retention of " + c.key());
            }
            boolean erase = onErasure.equals("erase");
            if (erase ? !c.canErase : !c.canKeep) {
                throw new IllegalStateException("The retention of " + c.key() + " does not support " + onErasure);
            }
            String[] parts = keep.split("-");
            r.put(c, new Rule(c, Integer.parseInt(parts[0]), Unit.valueOf(parts[1].toUpperCase(Locale.ROOT)), erase));
        }
        return new Retention(r);
    }

    private static String required(Function<String, String> property, String key) {
        String v = property.apply(key);
        if (v == null) {
            throw new IllegalStateException("Missing mikraal.privacy.retention." + key);
        }
        return v;
    }

    public Rule of(Category category) {
        return rules.get(category);
    }

    public boolean erases(Category category) {
        return rules.get(category).erase();
    }

    public List<Rule> all() {
        return new ArrayList<>(rules.values());
    }

    /** Until when somebody whose data were deleted may still have to be identified: the longest of what is kept. */
    public LocalDate identityUntil(LocalDate lastDay, LocalDate roundEnd) {
        return rules.values().stream().filter(r -> !r.erase()).map(r -> r.until(lastDay, roundEnd)).max(LocalDate::compareTo).orElse(lastDay);
    }
}
