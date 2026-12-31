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
    /** Written by a person, who chooses when: at any hour and each on its own. */
    NOTICE("notice", Topic.NOTICES, Audience.FAMILY, "notice", Set.of(Field.GROUP, Field.SECTION)),

    /** Written by a person too, but published by the group for everyone, perhaps on its own: it waits for the morning. */
    ANNOUNCEMENT("announcement", Topic.NOTICES, Audience.FAMILY, "announcement", Set.of(Field.GROUP)),
    ANNOUNCEMENT_REMINDER("announcement-reminder", Topic.REMINDERS, Audience.FAMILY, "announcement", Set.of(Field.GROUP)),

    ENROLLMENT_UPDATE("enrollment-update", Topic.RESOLUTIONS, Audience.APPLICANT, "enrollment", Set.of(Field.GROUP)),
    /** The same for a document, some data or the health record: it does not know which one it was. */
    REQUEST_RESOLVED("request-resolved", Topic.RESOLUTIONS, Audience.FAMILY, "child", Set.of(Field.GROUP)),

    DOCUMENT_REQUESTED("document-requested", Topic.REQUESTS, Audience.FAMILY, "document", Set.of(Field.GROUP)),
    TEXT_TO_SIGN("text-to-sign", Topic.REQUESTS, Audience.FAMILY, "signature", Set.of(Field.GROUP)),
    UPDATE_PERIOD_OPENED("update-period-opened", Topic.REQUESTS, Audience.FAMILY, "update-period", Set.of(Field.GROUP, Field.DEADLINE)),
    RENEWAL_OPENED("renewal-opened", Topic.REQUESTS, Audience.FAMILY, "renewal", Set.of(Field.GROUP, Field.DEADLINE)),

    DOCUMENT_EXPIRING("document-expiring", Topic.REMINDERS, Audience.FAMILY, "document", Set.of(Field.GROUP)),
    UPDATE_REMINDER("update-reminder", Topic.REMINDERS, Audience.FAMILY, "update-period", Set.of(Field.GROUP, Field.DEADLINE)),
    RENEWAL_REMINDER("renewal-reminder", Topic.REMINDERS, Audience.FAMILY, "renewal", Set.of(Field.GROUP, Field.DEADLINE)),

    /** What the kraal decides about an activity (package 12). None says which one it is. */
    ACTIVITY_PUBLISHED("activity-published", Topic.NOTICES, Audience.FAMILY, "activity", Set.of(Field.GROUP)),
    ACTIVITY_CHANGED("activity-changed", Topic.NOTICES, Audience.FAMILY, "activity", Set.of(Field.GROUP)),
    ACTIVITY_CANCELLED("activity-cancelled", Topic.NOTICES, Audience.FAMILY, "activity", Set.of(Field.GROUP)),
    /** Without its deadline: it has an hour, and the app says it. */
    ACTIVITY_PLACE_OFFERED("activity-place-offered", Topic.REQUESTS, Audience.FAMILY, "activity", Set.of(Field.GROUP)),
    ACTIVITY_TO_SIGN("activity-to-sign", Topic.REQUESTS, Audience.FAMILY, "activity", Set.of(Field.GROUP)),
    ACTIVITY_REMINDER("activity-reminder", Topic.REMINDERS, Audience.FAMILY, "activity", Set.of(Field.GROUP)),

    /** About paying (package 13): never how much nor for what. The first one can be of several payments of the same member. */
    PAYMENT_REQUESTED("payment-requested", Topic.REQUESTS, Audience.FAMILY, "payments", Set.of(Field.GROUP)),
    PAYMENT_REJECTED("payment-rejected", Topic.RESOLUTIONS, Audience.FAMILY, "payment", Set.of(Field.GROUP)),
    PAYMENT_VERIFIED("payment-verified", Topic.RESOLUTIONS, Audience.FAMILY, "payment", Set.of(Field.GROUP)),
    /** It was marked as paid by hand and it was not so (package 17). */
    PAYMENT_REOPENED("payment-reopened", Topic.RESOLUTIONS, Audience.FAMILY, "payment", Set.of(Field.GROUP)),
    PAYMENT_OVERDUE("payment-overdue", Topic.REMINDERS, Audience.FAMILY, "payment", Set.of(Field.GROUP)),

    /** About one's data (package 14). To whoever asked, or to whoever the answer concerns: never what was asked. */
    DATA_EXPORT_READY("data-export-ready", Topic.RESOLUTIONS, Audience.ACCOUNT, "privacy", Set.of(Field.GROUP)),
    RIGHTS_REQUEST_RESOLVED("rights-request-resolved", Topic.RESOLUTIONS, Audience.ACCOUNT, "privacy", Set.of(Field.GROUP)),
    RIGHTS_REQUEST_SUBMITTED("rights-request-submitted", Topic.REVIEW, Audience.COORDINATION, null, Set.of(Field.GROUP)),
    RIGHTS_REQUEST_DUE("rights-request-due", Topic.REVIEW, Audience.COORDINATION, null, Set.of(Field.GROUP)),

    CAME_OF_AGE("came-of-age", Topic.MEMBERSHIP, Audience.FAMILY, "child", Set.of(Field.GROUP)),
    MEMBER_WITHDRAWN("member-withdrawn", Topic.MEMBERSHIP, Audience.FAMILY, "child", Set.of(Field.GROUP)),
    SECTION_CHANGED("section-changed", Topic.MEMBERSHIP, Audience.FAMILY, "child", Set.of(Field.GROUP, Field.SECTION)),

    /** A change of a record waits. The email does not say it is a record's: only that there is something to review. */
    REVIEW_NEEDED("review-needed", Topic.REVIEW, Audience.COORDINATION, null, Set.of(Field.GROUP)),
    SECTION_TO_REVIEW("section-to-review", Topic.REVIEW, Audience.COORDINATION, null, Set.of(Field.GROUP)),

    /** The provider stopped accepting the group's mailbox. It leaves from mikraal's address, never from that one. */
    EMAIL_ACCOUNT_DISCONNECTED("email-account-disconnected", Topic.MAILBOX, Audience.COORDINATION, null, Set.of(Field.GROUP)),

    /** To the treasury (package 13). */
    PAYMENT_PLAN_TO_CONFIRM("payment-plan-to-confirm", Topic.REVIEW, Audience.COORDINATION, null, Set.of(Field.GROUP)),
    REFUND_TO_SETTLE("refund-to-settle", Topic.REVIEW, Audience.COORDINATION, null, Set.of(Field.GROUP)),
    /** To the whole group coordination: if none of them did it, the families are about to transfer to somebody else. */
    GROUP_ACCOUNT_CHANGED("group-account-changed", Topic.ACCOUNT, Audience.COORDINATION, null, Set.of(Field.GROUP)),

    /** Not queued: what leaves when several of a topic go together. */
    SEVERAL("several", null, Audience.FAMILY, "home", Set.of(Field.GROUP)),
    SEVERAL_TO_REVIEW("several-to-review", null, Audience.COORDINATION, null, Set.of(Field.GROUP));

    static final String PUSH = "push";
    static final String EMAIL = "email";

    enum Audience {
        FAMILY, APPLICANT, ACCOUNT, COORDINATION
    }

    enum Field {
        GROUP("{group}"),
        SECTION("{section}"),
        /** The last day to answer: a date, never what for. */
        DEADLINE("{deadline}");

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
    private final Topic topic;
    private final Audience audience;
    private final String screen;
    private final Set<Field> fields;

    Template(String kind, Topic topic, Audience audience, String screen, Set<Field> fields) {
        this.kind = kind;
        this.topic = topic;
        this.audience = audience;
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

    Topic topic() {
        return topic;
    }

    Audience audience() {
        return audience;
    }

    /** What the app opens when it is tapped; null if it has no push. */
    String screen() {
        return screen;
    }

    Set<Field> fields() {
        return fields;
    }

    /** The kraal has no app: its people get only email. */
    Set<String> channels() {
        return audience == Audience.COORDINATION ? Set.of(EMAIL) : Set.of(PUSH, EMAIL);
    }

    /**
     * Everything but a scouter's notice to their section and the change of the group's account, which may be a fraud: it waits
     * for the morning and goes with others of its topic.
     */
    boolean automatic() {
        return this != NOTICE && this != GROUP_ACCOUNT_CHANGED;
    }

    /** The one that stands for several of this one's topic. */
    Template several() {
        return audience == Audience.COORDINATION ? SEVERAL_TO_REVIEW : SEVERAL;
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
