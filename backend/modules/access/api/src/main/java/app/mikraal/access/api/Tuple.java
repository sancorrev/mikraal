package app.mikraal.access.api;

/**
 * Granted relation: {@code subject} has {@code relation} on {@code object}. The subject is an account
 * ({@code account:<id>}) or another object (for example, the group of a section).
 */
public record Tuple(FgaObject subject, String relation, FgaObject object) {

    public static Tuple of(FgaObject subject, String relation, FgaObject object) {
        return new Tuple(subject, relation, object);
    }
}
