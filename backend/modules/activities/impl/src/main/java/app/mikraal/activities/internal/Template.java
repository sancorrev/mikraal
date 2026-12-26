package app.mikraal.activities.internal;

import app.mikraal.platform.language.Language;
import app.mikraal.platform.language.TextCatalog;
import java.util.Map;
import java.util.Set;

/**
 * Package 11. The texts of the notifications port, one template per kind, and the only fields each one can name. A
 * push is seen by anyone who looks at the phone, so {@link Field} is a closed list: a health field, an amount, a reason
 * or a person's name has no way in. NotificationTemplatesTest checks the catalog too.
 */
enum Template {
    NOTICE("notice", "notice", Set.of(Field.GROUP, Field.SECTION));

    enum Field {
        GROUP("{group}"),
        SECTION("{section}");

        private final String placeholder;

        Field(String placeholder) {
            this.placeholder = placeholder;
        }

        String placeholder() {
            return placeholder;
        }
    }

    record Text(String title, String body) {
    }

    static final String CATALOG = "notifications";

    private final String kind;
    private final String screen;
    private final Set<Field> fields;

    Template(String kind, String screen, Set<Field> fields) {
        this.kind = kind;
        this.screen = screen;
        this.fields = fields;
    }

    static Template of(String kind) {
        for (Template t : values()) {
            if (t.kind.equals(kind)) {
                return t;
            }
        }
        throw new IllegalArgumentException("Unknown notification kind");
    }

    String kind() {
        return kind;
    }

    /** What the app opens when it is tapped. */
    String screen() {
        return screen;
    }

    Set<Field> fields() {
        return fields;
    }

    Text push(TextCatalog texts, Language language, Map<Field, String> values) {
        return new Text(render(texts, "push.title", language, values), render(texts, "push.body", language, values));
    }

    Text email(TextCatalog texts, Language language, Map<Field, String> values) {
        return new Text(render(texts, "email.subject", language, values), render(texts, "email.body", language, values));
    }

    private String render(TextCatalog texts, String key, Language language, Map<Field, String> values) {
        String r = texts.text(CATALOG, kind + "." + key, language);
        for (Field f : fields) {
            r = r.replace(f.placeholder(), values.get(f));
        }
        return r;
    }
}
