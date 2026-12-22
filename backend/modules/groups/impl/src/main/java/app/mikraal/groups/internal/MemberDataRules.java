package app.mikraal.groups.internal;

import app.mikraal.groups.api.MemberDataChanges;
import app.mikraal.groups.api.MemberDataChanges.Address;
import app.mikraal.groups.api.MemberDataChanges.Decision;
import app.mikraal.groups.api.MemberDataChanges.MemberData;
import app.mikraal.platform.errors.BusinessError;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Package 08. Rules of a data change without a database: which fields, which values and which decisions are valid.
 * Errors name the wrong fields (paths like {@code value.phone}), never their values.
 */
final class MemberDataRules {

    private static final Pattern POSTAL_CODE = Pattern.compile("^[0-9]{5}$");
    private static final Pattern PHONE = Pattern.compile("^[+0-9 ()-]{3,40}$");
    /** Fields that can be cleared: name, surnames and birth date always have a value. */
    private static final Set<String> CLEARABLE = Set.of(MemberDataChanges.ADDRESS, MemberDataChanges.PHONE, MemberDataChanges.SCHOOL);

    private MemberDataRules() {
    }

    /** Checks a new change: listed fields, the school only if the group asks for it, and new values that are valid. */
    static void validate(MemberDataChanges.NewChange n, boolean askSchool, LocalDate today) {
        List<String> wrong = new ArrayList<>();
        if (n == null) {
            throw invalid(List.of("id"));
        }
        if (n.id() == null) {
            wrong.add("id");
        }
        if (n.before() == null) {
            wrong.add("before");
        }
        if (n.value() == null) {
            wrong.add("value");
        }
        if (n.fields() == null || n.fields().isEmpty() || n.fields().size() > MemberDataChanges.FIELDS.size()) {
            wrong.add("fields");
        } else {
            Set<String> seen = new HashSet<>();
            for (int i = 0; i < n.fields().size(); i++) {
                String f = n.fields().get(i);
                if (f == null || !MemberDataChanges.FIELDS.contains(f) || !seen.add(f)
                        || (MemberDataChanges.SCHOOL.equals(f) && !askSchool)) {
                    wrong.add("fields[" + i + "]");
                }
            }
            if (wrong.isEmpty()) {
                for (String f : n.fields()) {
                    Object value = get(n.value(), f);
                    if (!valid(f, value, today)) {
                        wrong.add("value." + f);
                    } else if (Objects.equals(value, get(n.before(), f))) {
                        // Only the fields that change: the same value as the one in front is not a change.
                        wrong.add("value." + f);
                    }
                }
            }
        }
        if (!wrong.isEmpty()) {
            throw invalid(wrong);
        }
    }

    /** One decision per field of the request, approve or reject; a rejection carries the reason for the family. */
    static List<Decision> decisions(List<String> fields, List<Decision> decisions) {
        if (decisions == null || decisions.isEmpty()) {
            throw invalid(List.of("decisions"));
        }
        List<String> wrong = new ArrayList<>();
        Map<String, Decision> byField = new LinkedHashMap<>();
        for (int i = 0; i < decisions.size(); i++) {
            Decision d = decisions.get(i);
            if (d == null || d.field() == null || !fields.contains(d.field()) || byField.containsKey(d.field())) {
                wrong.add("decisions[" + i + "].field");
                continue;
            }
            if (!MemberDataChanges.APPROVE.equals(d.decision()) && !MemberDataChanges.REJECT.equals(d.decision())) {
                wrong.add("decisions[" + i + "].decision");
                continue;
            }
            boolean reject = MemberDataChanges.REJECT.equals(d.decision());
            String reason = d.reason() == null || d.reason().isBlank() ? null : d.reason();
            if ((reject && reason == null) || (reason != null && reason.length() > 500)) {
                wrong.add("decisions[" + i + "].reason");
                continue;
            }
            byField.put(d.field(), new Decision(d.field(), d.decision(), reason));
        }
        if (wrong.isEmpty() && byField.size() != fields.size()) {
            wrong.add("decisions");
        }
        if (!wrong.isEmpty()) {
            throw invalid(wrong);
        }
        // In the request's order.
        return fields.stream().map(byField::get).toList();
    }

    /** Status of a resolution: all approved, all rejected or a part («adjust and approve»). */
    static String status(List<Decision> decisions) {
        long approved = decisions.stream().filter(d -> MemberDataChanges.APPROVE.equals(d.decision())).count();
        return approved == decisions.size() ? ChangeRequestStateMachine.APPROVED
                : approved == 0 ? ChangeRequestStateMachine.REJECTED : ChangeRequestStateMachine.ADJUSTED;
    }

    static boolean valid(String field, Object value, LocalDate today) {
        if (value == null) {
            return CLEARABLE.contains(field);
        }
        return switch (field) {
            case MemberDataChanges.NAME, MemberDataChanges.SURNAMES -> text(value, 100);
            case MemberDataChanges.BIRTH_DATE -> value instanceof LocalDate d && !d.isAfter(today) && d.isAfter(today.minusYears(100));
            case MemberDataChanges.ADDRESS -> value instanceof Address a && text(a.line(), 200) && a.postalCode() != null
                    && POSTAL_CODE.matcher(a.postalCode()).matches() && text(a.municipality(), 100)
                    && (a.province() == null || text(a.province(), 100));
            case MemberDataChanges.PHONE -> value instanceof String s && PHONE.matcher(s).matches();
            case MemberDataChanges.SCHOOL -> text(value, 150);
            default -> false;
        };
    }

    private static boolean text(Object value, int max) {
        return value instanceof String s && !s.isBlank() && s.length() <= max;
    }

    static Object get(MemberData d, String field) {
        if (d == null) {
            return null;
        }
        return switch (field) {
            case MemberDataChanges.NAME -> d.name();
            case MemberDataChanges.SURNAMES -> d.surnames();
            case MemberDataChanges.BIRTH_DATE -> d.birthDate();
            case MemberDataChanges.ADDRESS -> d.address();
            case MemberDataChanges.PHONE -> d.phone();
            case MemberDataChanges.SCHOOL -> d.school();
            default -> throw new IllegalArgumentException("Unknown field");
        };
    }

    /** Only the listed fields of the data; the rest stay empty. */
    static MemberData only(MemberData d, List<String> fields) {
        if (d == null) {
            return new MemberData(null, null, null, null, null, null);
        }
        return new MemberData(
                fields.contains(MemberDataChanges.NAME) ? d.name() : null,
                fields.contains(MemberDataChanges.SURNAMES) ? d.surnames() : null,
                fields.contains(MemberDataChanges.BIRTH_DATE) ? d.birthDate() : null,
                fields.contains(MemberDataChanges.ADDRESS) ? d.address() : null,
                fields.contains(MemberDataChanges.PHONE) ? d.phone() : null,
                fields.contains(MemberDataChanges.SCHOOL) ? d.school() : null);
    }

    /** The fields whose value is different in a and b. */
    static List<String> differing(List<String> fields, MemberData a, MemberData b) {
        return fields.stream().filter(f -> !Objects.equals(get(a, f), get(b, f))).toList();
    }

    static BusinessError invalid(List<String> fields) {
        return new BusinessError("invalid-request", 400, Map.of("fields", fields));
    }
}
