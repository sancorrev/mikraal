package app.mikraal.groups.internal;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Currency;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import app.mikraal.platform.files.PlainPdf;
import app.mikraal.platform.files.PlainPdf.Line;
import app.mikraal.platform.language.Language;
import app.mikraal.platform.language.MissingText;
import app.mikraal.platform.language.TextCatalog;
import app.mikraal.platform.personaldata.Export;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.databind.json.JsonMapper;

/** Package 14. The copy of the data as a ZIP: a PDF to read, the same in JSON for another program, and the files. */
final class DataExportDocument {

    static final String CATALOG = "data-export";
    private static final Logger LOG = LoggerFactory.getLogger(DataExportDocument.class);
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter MOMENT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final TextCatalog texts;
    private final JsonMapper json;

    DataExportDocument(TextCatalog texts, JsonMapper json) {
        this.texts = texts;
        this.json = json;
    }

    byte[] render(Export export, String group, Instant at, ZoneId zone, Language language) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out, StandardCharsets.UTF_8)) {
            put(zip, text("file.pdf", language), PlainPdf.render(text("title", language), lines(export, group, at, zone, language)));
            put(zip, text("file.json", language), json.writeValueAsBytes(data(export, group, at)));
            Set<String> used = new HashSet<>();
            for (Export.File f : export.files()) {
                put(zip, unique(used, text("folder." + f.folder(), language) + "/" + safe(f.name())), f.content());
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return out.toByteArray();
    }

    private static void put(ZipOutputStream zip, String name, byte[] content) throws IOException {
        zip.putNextEntry(new ZipEntry(name));
        zip.write(content);
        zip.closeEntry();
    }

    /** The name comes from whoever uploaded it: never a path that leaves the folder where the ZIP is opened. */
    private static String safe(String name) {
        String r = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").replaceAll("^\\.+", "_").strip();
        return r.isEmpty() ? "_" : r;
    }

    private static String unique(Set<String> used, String name) {
        int dot = name.lastIndexOf('.');
        String stem = dot > name.lastIndexOf('/') ? name.substring(0, dot) : name;
        String extension = name.substring(stem.length());
        String r = name;
        for (int n = 2; !used.add(r.toLowerCase(java.util.Locale.ROOT)); n++) {
            r = stem + " (" + n + ")" + extension;
        }
        return r;
    }

    // --- JSON ---

    private static Map<String, Object> data(Export export, String group, Instant at) {
        Map<String, Object> sections = new LinkedHashMap<>();
        export.sections().forEach((key, records) -> sections.put(key, records.stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            r.values().forEach((field, value) -> m.put(field, plain(value)));
            return m;
        }).toList()));
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("generatedAt", at.toString());
        r.put("group", group);
        r.put("sections", sections);
        r.put("filesLeftOut", export.leftOut());
        return r;
    }

    private static Object plain(Object value) {
        return switch (value) {
            case Export.Code c -> c.value();
            case Export.Cents c -> c.value();
            case Instant i -> i.toString();
            case LocalDate d -> d.toString();
            case List<?> l -> l.stream().map(DataExportDocument::plain).toList();
            default -> value;
        };
    }

    // --- PDF ---

    private List<Line> lines(Export export, String group, Instant at, ZoneId zone, Language language) {
        List<Line> r = new ArrayList<>();
        r.add(new Line(text("title", language), true));
        r.add(new Line(group, false));
        r.add(new Line(text("made", language) + " " + MOMENT.format(at.atZone(zone)), false));
        r.add(Line.BLANK);
        r.add(new Line(text("intro", language), false));
        export.sections().forEach((key, records) -> {
            r.add(Line.BLANK);
            r.add(new Line(label("section", key, language), true));
            for (Export.Fields f : records) {
                r.add(Line.BLANK);
                f.values().forEach((field, value) -> field(r, field, value, zone, language));
            }
        });
        if (!export.leftOut().isEmpty()) {
            r.add(Line.BLANK);
            r.add(new Line(text("left-out", language), true));
            export.leftOut().forEach(n -> r.add(new Line("- " + n, false)));
        }
        return r;
    }

    private void field(List<Line> to, String field, Object value, ZoneId zone, Language language) {
        String label = label("field", field, language) + ": ";
        if (value instanceof List<?> l && l.stream().noneMatch(Export.Code.class::isInstance)) {
            to.add(new Line(label, false));
            l.forEach(v -> to.add(new Line("   - " + shown(field, v, zone, language), false)));
            return;
        }
        String[] text = shown(field, value, zone, language).split("\\R");
        to.add(new Line(label + text[0], false));
        for (int i = 1; i < text.length; i++) {
            to.add(new Line("   " + text[i], false));
        }
    }

    private String shown(String field, Object value, ZoneId zone, Language language) {
        return switch (value) {
            case Export.Code c -> label("code." + field, c.value(), language);
            case Export.Cents c -> {
                NumberFormat f = NumberFormat.getCurrencyInstance(language.locale());
                f.setCurrency(Currency.getInstance("EUR"));
                yield f.format(java.math.BigDecimal.valueOf(c.value(), 2)).replace('\u00a0', ' ').replace('\u202f', ' ');
            }
            case Boolean b -> text(b ? "yes" : "no", language);
            case LocalDate d -> DAY.format(d);
            case Instant i -> MOMENT.format(i.atZone(zone));
            case List<?> l -> String.join(", ", l.stream().map(v -> shown(field, v, zone, language)).toList());
            default -> value.toString();
        };
    }

    private String text(String key, Language language) {
        return texts.text(CATALOG, key, language);
    }

    /** Somebody's data are not left without their copy because a label is missing: it goes with its code, and an alert. */
    private String label(String kind, String key, Language language) {
        try {
            return text(kind + "." + key, language);
        } catch (MissingText e) {
            LOG.error("ALERT the copy of the data has no text for {}.{}", kind, key);
            return key;
        }
    }
}
