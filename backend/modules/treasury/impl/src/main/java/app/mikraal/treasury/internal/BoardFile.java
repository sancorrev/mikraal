package app.mikraal.treasury.internal;

import app.mikraal.platform.language.Language;
import app.mikraal.platform.language.TextCatalog;
import app.mikraal.treasury.api.PaymentControl;
import app.mikraal.treasury.api.PaymentManagement;
import app.mikraal.treasury.api.Payments;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.text.DecimalFormatSymbols;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Package 17. Who has paid, as a CSV that a spreadsheet opens as it is: with its mark of UTF-8, semicolons and the decimals of the
 * language. A cell never starts a formula.
 */
class BoardFile {

    private static final String CATALOG = "payment-board";
    private static final String MARK = "\uFEFF";
    private static final String FORMULA = "=+-@\t\r";

    private final TextCatalog texts;

    BoardFile(TextCatalog texts) {
        this.texts = texts;
    }

    Payments.File of(PaymentControl.Board b, LocalDate today, Language language) {
        List<List<String>> lines = new ArrayList<>();
        List<String> header = new ArrayList<>(List.of(text("surnames", language), text("name", language), text("section", language)));
        b.parts().forEach(p -> header.add(texts.text(CATALOG, "part", language, String.valueOf(p.position()))));
        header.addAll(List.of(text("asked", language), text("paid", language), text("left", language)));
        lines.add(header);
        b.rows().forEach(r -> lines.add(line(b, r, language)));
        String csv = MARK + lines.stream().map(l -> l.stream().map(BoardFile::cell).collect(Collectors.joining(";")) + "\r\n").collect(Collectors.joining());
        return new Payments.File(csv.getBytes(StandardCharsets.UTF_8), "text/csv", text("file", language) + "-" + today + ".csv");
    }

    private List<String> line(PaymentControl.Board b, PaymentControl.Row r, Language language) {
        PaymentManagement.Member m = r.member();
        List<String> line = new ArrayList<>(List.of(m.surnames(), m.name(), m.section() == null ? text("none", language) : m.section().name()));
        for (PaymentControl.Part part : b.parts()) {
            line.add(r.payments().stream().filter(p -> p.position() == part.position())
                    .map(p -> text("status." + (p.overdue() ? "overdue" : p.status()), language)).distinct().collect(Collectors.joining(", ")));
            if (line.getLast().isEmpty()) {
                line.set(line.size() - 1, text("status.not-asked", language));
            }
        }
        line.addAll(List.of(money(r.askedCents(), language), money(r.paidCents(), language), money(r.leftCents(), language)));
        return line;
    }

    private static String money(long cents, Language language) {
        return BigDecimal.valueOf(cents, 2).toPlainString().replace('.', DecimalFormatSymbols.getInstance(language.locale()).getDecimalSeparator());
    }

    /** What somebody wrote, like a name, is only text: a quote before it keeps a spreadsheet from running it. */
    private static String cell(String value) {
        String safe = !value.isEmpty() && FORMULA.indexOf(value.charAt(0)) >= 0 ? "'" + value : value;
        return "\"" + safe.replace("\"", "\"\"") + "\"";
    }

    private String text(String key, Language language) {
        return texts.text(CATALOG, key, language);
    }
}
