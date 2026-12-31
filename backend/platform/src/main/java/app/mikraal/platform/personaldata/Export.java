package app.mikraal.platform.personaldata;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The copy being written: records grouped by section, and files. It says nothing about how it is shown; whoever renders
 * it gives each section and field its text.
 */
public final class Export {

    /** One of a closed list of values, which the reader sees with its text and not as it is stored. */
    public record Code(String value) {
    }

    /** An amount in cents. */
    public record Cents(int value) {
    }

    public record File(String folder, String name, String mimeType, byte[] content) {
    }

    /** The fields of a record, in order. What has no value is left out. */
    public static final class Fields {

        private final Map<String, Object> values = new LinkedHashMap<>();

        public Fields text(String field, String value) {
            return put(field, value == null || value.isBlank() ? null : value);
        }

        public Fields date(String field, LocalDate value) {
            return put(field, value);
        }

        public Fields instant(String field, Instant value) {
            return put(field, value);
        }

        public Fields code(String field, String value) {
            return put(field, value == null ? null : new Code(value));
        }

        public Fields codes(String field, Collection<String> values) {
            return put(field, values == null || values.isEmpty() ? null : values.stream().sorted().map(Code::new).toList());
        }

        public Fields texts(String field, Collection<String> values) {
            return put(field, values == null || values.isEmpty() ? null : List.copyOf(values));
        }

        public Fields cents(String field, Integer value) {
            return put(field, value == null ? null : new Cents(value));
        }

        public Fields yesNo(String field, Boolean value) {
            return put(field, value);
        }

        private Fields put(String field, Object value) {
            if (value != null) {
                values.put(field, value);
            }
            return this;
        }

        public Map<String, Object> values() {
            return values;
        }
    }

    private final long fileBudget;
    private final Map<String, List<Fields>> sections = new LinkedHashMap<>();
    private final List<File> files = new ArrayList<>();
    private final List<String> leftOut = new ArrayList<>();
    private long used;

    /** @param fileBudget how many bytes of files fit; the rest are named, not included */
    public Export(long fileBudget) {
        this.fileBudget = fileBudget;
    }

    /** A new record in the section. */
    public Fields add(String section) {
        Fields f = new Fields();
        sections.computeIfAbsent(section, k -> new ArrayList<>()).add(f);
        return f;
    }

    /** Whether a file of that size still fits. If not, its name is noted and the caller does not even read it. */
    public boolean fits(String name, long size) {
        if (used + size > fileBudget) {
            leftOut.add(name);
            return false;
        }
        return true;
    }

    public void file(String folder, String name, String mimeType, byte[] content) {
        used += content.length;
        files.add(new File(folder, name, mimeType, content));
    }

    public Map<String, List<Fields>> sections() {
        return sections;
    }

    public List<File> files() {
        return files;
    }

    public List<String> leftOut() {
        return leftOut;
    }
}
