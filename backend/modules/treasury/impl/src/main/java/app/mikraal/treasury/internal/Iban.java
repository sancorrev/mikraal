package app.mikraal.treasury.internal;

import java.math.BigInteger;
import java.util.Locale;
import java.util.Optional;

/** Package 13. An account number without spaces and with its check digits right. */
final class Iban {

    private static final int SPANISH_LENGTH = 24;

    private Iban() {
    }

    static Optional<String> parse(String text) {
        if (text == null) {
            return Optional.empty();
        }
        String s = text.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
        if (!s.matches("[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}") || (s.startsWith("ES") && s.length() != SPANISH_LENGTH)) {
            return Optional.empty();
        }
        StringBuilder digits = new StringBuilder();
        (s.substring(4) + s.substring(0, 4)).chars().forEach(c -> digits.append(Character.digit(c, 36)));
        return new BigInteger(digits.toString()).mod(BigInteger.valueOf(97)).intValue() == 1 ? Optional.of(s) : Optional.empty();
    }
}
