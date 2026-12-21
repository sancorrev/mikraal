package app.mikraal.groups.internal;

import app.mikraal.groups.api.HealthRecords;
import app.mikraal.groups.api.HealthRecords.Block;
import app.mikraal.groups.api.HealthRecords.Content;
import app.mikraal.platform.errors.BusinessError;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 07. The rules of the health record's content, without the database. The content is kept exactly as the
 * family writes it: nothing is trimmed, completed or interpreted. An invalid content answers {@code invalid-request}
 * with the paths of the wrong fields (never their values).
 */
final class HealthContentRules {

    static final Set<String> ANSWERS = Collections.unmodifiableSet(new HashSet<>(List.of(
            HealthRecords.YES, HealthRecords.NO, HealthRecords.UNANSWERED)));
    static final Set<String> KINDS = Collections.unmodifiableSet(new HashSet<>(List.of(HealthRecords.TEXT, HealthRecords.YES_NO)));
    static final int MAX_ITEMS = 20;
    static final int MAX_CONTACTS = 5;
    static final int MAX_FIELDS = 5;

    private HealthContentRules() {
    }

    /**
     * Checks a content against the group's active extra fields (id and kind) and returns it with an empty list where
     * the extra fields were left out.
     */
    static Content validate(Content c, Map<UUID, String> activeFields) {
        if (c == null) {
            throw invalid(List.of("content"));
        }
        List<String> bad = new ArrayList<>();
        if (c.allergies() == null || !ANSWERS.contains(c.allergies().answer()) || c.allergies().items() == null) {
            bad.add("allergies");
        } else {
            items(bad, "allergies", c.allergies().answer(), c.allergies().items().size());
            for (int i = 0; i < c.allergies().items().size(); i++) {
                HealthRecords.Allergy a = c.allergies().items().get(i);
                String p = "allergies.items[" + i + "]";
                if (a == null) {
                    bad.add(p);
                    continue;
                }
                required(bad, p + ".what", a.what(), 500);
                optional(bad, p + ".reaction", a.reaction(), 1000);
                optional(bad, p + ".action", a.action(), 1000);
            }
        }
        if (c.medication() == null || !ANSWERS.contains(c.medication().answer()) || c.medication().items() == null) {
            bad.add("medication");
        } else {
            items(bad, "medication", c.medication().answer(), c.medication().items().size());
            for (int i = 0; i < c.medication().items().size(); i++) {
                HealthRecords.Medicine m = c.medication().items().get(i);
                String p = "medication.items[" + i + "]";
                if (m == null) {
                    bad.add(p);
                    continue;
                }
                required(bad, p + ".name", m.name(), 200);
                optional(bad, p + ".dose", m.dose(), 500);
                optional(bad, p + ".schedule", m.schedule(), 1000);
                if (m.carriesIt() == null) {
                    bad.add(p + ".carriesIt");
                }
            }
        }
        block(bad, "diet", c.diet());
        block(bad, "conditions", c.conditions());
        block(bad, "observations", c.observations());
        if (c.emergencyContacts() == null || c.emergencyContacts().size() > MAX_CONTACTS) {
            bad.add("emergencyContacts");
        } else {
            for (int i = 0; i < c.emergencyContacts().size(); i++) {
                HealthRecords.Contact k = c.emergencyContacts().get(i);
                String p = "emergencyContacts[" + i + "]";
                if (k == null) {
                    bad.add(p);
                    continue;
                }
                required(bad, p + ".name", k.name(), 200);
                if (k.phone() == null || k.phone().isBlank() || k.phone().length() < 3 || k.phone().length() > 40) {
                    bad.add(p + ".phone");
                }
                optional(bad, p + ".relationship", k.relationship(), 60);
            }
        }
        List<HealthRecords.ExtraAnswer> extra = c.extraFields() == null ? List.of() : c.extraFields();
        if (extra.size() > MAX_FIELDS) {
            bad.add("extraFields");
        } else {
            Set<UUID> seen = new HashSet<>();
            for (int i = 0; i < extra.size(); i++) {
                HealthRecords.ExtraAnswer e = extra.get(i);
                String p = "extraFields[" + i + "]";
                if (e == null || e.fieldId() == null || !activeFields.containsKey(e.fieldId()) || !seen.add(e.fieldId())) {
                    bad.add(p);
                    continue;
                }
                if (HealthRecords.YES_NO.equals(activeFields.get(e.fieldId()))) {
                    if (!ANSWERS.contains(e.answer()) || e.text() != null) {
                        bad.add(p);
                    }
                } else if (e.answer() != null || (e.text() != null && (e.text().isBlank() || e.text().length() > 2000))) {
                    bad.add(p);
                }
            }
        }
        if (!bad.isEmpty()) {
            throw invalid(bad);
        }
        return new Content(c.allergies(), c.medication(), c.diet(), c.conditions(), c.observations(), c.emergencyContacts(),
                extra);
    }

    /** The group's extra fields: at most 5, each id once, a label and a known kind. */
    static void validateForm(HealthRecords.Form f) {
        if (f == null || f.fields() == null || f.fields().size() > MAX_FIELDS) {
            throw invalid(List.of("fields"));
        }
        List<String> bad = new ArrayList<>();
        Set<UUID> seen = new HashSet<>();
        for (int i = 0; i < f.fields().size(); i++) {
            HealthRecords.Field x = f.fields().get(i);
            if (x == null || x.id() == null || !seen.add(x.id()) || x.label() == null || x.label().isBlank()
                    || x.label().length() > 200 || !KINDS.contains(x.kind())) {
                bad.add("fields[" + i + "]");
            }
        }
        if (!bad.isEmpty()) {
            throw invalid(bad);
        }
    }

    /**
     * The paths of the fields that differ between two contents, such as {@code medication.items[0].dose}: so that a
     * correction by the group is never silent. Values are never part of the answer.
     */
    static List<String> changes(JsonMapper json, Content before, Content after) {
        Set<String> r = new LinkedHashSet<>();
        diff(json.valueToTree(before), json.valueToTree(after), "", r);
        return new ArrayList<>(r);
    }

    private static void diff(JsonNode a, JsonNode b, String path, Set<String> out) {
        if (a == null || a.isNull() || a.isMissingNode()) {
            if (b != null && !b.isNull() && !b.isMissingNode()) {
                out.add(path);
            }
            return;
        }
        if (b == null || b.isNull() || b.isMissingNode()) {
            out.add(path);
            return;
        }
        if (a.isObject() && b.isObject()) {
            Set<String> keys = new LinkedHashSet<>();
            a.propertyNames().forEach(keys::add);
            b.propertyNames().forEach(keys::add);
            for (String k : keys) {
                diff(a.get(k), b.get(k), path.isEmpty() ? k : path + "." + k, out);
            }
        } else if (a.isArray() && b.isArray()) {
            int n = Math.max(a.size(), b.size());
            for (int i = 0; i < n; i++) {
                diff(a.get(i), b.get(i), path + "[" + i + "]", out);
            }
        } else if (!a.equals(b)) {
            out.add(path);
        }
    }

    private static void items(List<String> bad, String block, String answer, int size) {
        boolean yes = HealthRecords.YES.equals(answer);
        if ((yes && size == 0) || (!yes && size > 0) || size > MAX_ITEMS) {
            bad.add(block + ".items");
        }
    }

    private static void block(List<String> bad, String name, Block b) {
        if (b == null || !ANSWERS.contains(b.answer())) {
            bad.add(name);
            return;
        }
        if (HealthRecords.YES.equals(b.answer())) {
            required(bad, name + ".details", b.details(), 2000);
        } else if (b.details() != null) {
            bad.add(name + ".details");
        }
    }

    private static void required(List<String> bad, String path, String v, int max) {
        if (v == null || v.isBlank() || v.length() > max) {
            bad.add(path);
        }
    }

    private static void optional(List<String> bad, String path, String v, int max) {
        if (v != null && (v.isBlank() || v.length() > max)) {
            bad.add(path);
        }
    }

    static BusinessError invalid(List<String> fields) {
        return new BusinessError("invalid-request", 400, Map.of("fields", fields));
    }
}
