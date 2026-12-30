package app.mikraal.treasury.internal;

import java.util.ArrayList;
import java.util.List;

/** Package 13. The arithmetic of a fee: cents are never lost nor made up. */
final class FeeCalculator {

    /** @param base without the discount */
    record Part(int baseCents, int amountCents) {
        int discountCents() {
            return baseCents - amountCents;
        }
    }

    private FeeCalculator() {
    }

    /** What the group takes off for someone with those many siblings in it. */
    static int percent(int siblings, int two, int threeOrMore) {
        return siblings < 1 ? 0 : siblings == 1 ? two : threeOrMore;
    }

    /** In equal parts that add up to the total; the cents left over go to the first ones. */
    static List<Integer> split(int total, int parts) {
        List<Integer> r = new ArrayList<>();
        for (int i = 0; i < parts; i++) {
            r.add(total / parts + (i < total % parts ? 1 : 0));
        }
        return r;
    }

    /** The discount, rounded to the nearest cent, is of the total, and only then is it split. */
    static List<Part> parts(int total, int percent, int parts) {
        int discount = (int) (((long) total * percent + 50) / 100);
        List<Integer> base = split(total, parts);
        List<Integer> amount = split(total - discount, parts);
        List<Part> r = new ArrayList<>();
        for (int i = 0; i < parts; i++) {
            r.add(new Part(base.get(i), amount.get(i)));
        }
        return r;
    }
}
