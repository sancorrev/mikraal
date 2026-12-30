package app.mikraal.treasury.internal;

import java.text.Normalizer;
import java.util.Locale;
import java.util.random.RandomGenerator;

/**
 * Package 13. What the family writes in the transfer, such as {@code NAV26-LHC-7Q4}: a clue of what it is about, five
 * characters by chance and a check character. Without 0, O, 1 nor I. It says nothing of who the member is, since it ends up in
 * a bank's records.
 */
final class PaymentReference {

    static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int CLUE = 3;
    private static final int RANDOM = 5;

    private PaymentReference() {
    }

    static String create(String title, int year, RandomGenerator random) {
        StringBuilder r = new StringBuilder();
        Normalizer.normalize(title, Normalizer.Form.NFD).toUpperCase(Locale.ROOT).chars()
                .filter(c -> c >= 'A' && c <= 'Z' && ALPHABET.indexOf(c) >= 0).limit(CLUE).forEach(c -> r.append((char) c));
        while (r.length() < CLUE) {
            r.append('X');
        }
        String digits = String.format("%02d", year % 100);
        if (digits.chars().allMatch(c -> ALPHABET.indexOf(c) >= 0)) {
            r.append(digits);
        }
        String clue = r.toString();
        StringBuilder code = new StringBuilder();
        for (int i = 0; i < RANDOM; i++) {
            code.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        }
        code.append(check(clue + code));
        return clue + "-" + code.substring(0, 3) + "-" + code.substring(3);
    }

    /** Whether nobody mistook a character when copying it. */
    static boolean valid(String reference) {
        String s = reference.replace("-", "");
        return s.length() > RANDOM + 1 && s.chars().allMatch(c -> ALPHABET.indexOf(c) >= 0)
                && s.charAt(s.length() - 1) == check(s.substring(0, s.length() - 1));
    }

    /** Luhn's algorithm over the 32 characters: it catches any wrong one and almost any two swapped. */
    static char check(String s) {
        int n = ALPHABET.length();
        int factor = 2;
        int sum = 0;
        for (int i = s.length() - 1; i >= 0; i--) {
            int addend = factor * ALPHABET.indexOf(s.charAt(i));
            factor = factor == 2 ? 1 : 2;
            sum += addend / n + addend % n;
        }
        return ALPHABET.charAt((n - sum % n) % n);
    }
}
