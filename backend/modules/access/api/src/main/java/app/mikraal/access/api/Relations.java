package app.mikraal.access.api;

/** Relations of the permission model ({@code modules/access/impl/src/main/resources/permissions/model.fga}). */
public final class Relations {

    // group
    public static final String COORDINATOR = "coordinator";
    public static final String SECRETARY = "secretary";
    public static final String TREASURY = "treasurer";
    // section, member and application
    public static final String GROUP = "group";
    public static final String SECTION = "section";
    public static final String SCOUTER = "scouter";
    public static final String HOLDER = "holder";
    public static final String GUARDIAN = "guardian";
    public static final String CAN_VIEW = "can_view";
    public static final String CAN_SUBMIT_DOCUMENTS = "can_submit_documents";
    public static final String CAN_SIGN = "can_sign";
    public static final String CAN_PAY = "can_pay";
    public static final String RECEIVES_NOTICES = "receives_notices";
    public static final String CAN_PICK_UP = "can_pick_up";
    public static final String VIEW_HEALTH = "view_health";
    public static final String MEMBER = "member";
    public static final String APPLICANT = "applicant";

    // Package 03
    public static final String MANAGE_FAMILIES = "manage_families";
    public static final String VIEW_ROSTER = "view_roster";
    public static final String VIEW_IN_KRAAL = "view_in_kraal";
    public static final String MANAGE_RIGHTS = "manage_rights";
    public static final String MANAGE_ENROLLMENTS = "manage_enrollments";

    // Package 05
    public static final String MANAGE_DOCUMENT_TYPES = "manage_document_types";
    public static final String MANAGE_HEALTH_FORM = "manage_health_form";
    public static final String REVIEW_AS_SECTION_COORDINATOR = "review_as_section_coordinator";
    public static final String REVIEW_AS_SECRETARY = "review_as_secretary";
    public static final String REVIEW_AS_GROUP_COORDINATOR = "review_as_group_coordinator";

    // Package 08
    public static final String MANAGE_UPDATE_PERIODS = "manage_update_periods";

    // Package 10
    public static final String MANAGE_ROUNDS = "manage_rounds";
    /** The group a withdrawn member left: only their record stays in the kraal. */
    public static final String FORMER_GROUP = "former_group";

    // Package 11
    public static final String SEND_NOTICES = "send_notices";
    public static final String VIEW_NOTICES = "view_notices";
    public static final String PUBLISH_ANNOUNCEMENTS = "publish_announcements";
    public static final String MANAGE_EMAIL_ACCOUNT = "manage_email_account";

    // Package 12
    public static final String MANAGE_ACTIVITIES = "manage_activities";
    public static final String VIEW_ACTIVITIES = "view_activities";
    public static final String FOLLOW_ACTIVITIES = "follow_activities";
    public static final String SIGN_UP_ON_THE_SPOT = "sign_up_on_the_spot";

    // Package 13
    public static final String MANAGE_PAYMENTS = "manage_payments";

    /** The six rights of a guardian, with their API name, and their relation in the model. */
    public static final java.util.Map<String, String> OF_RIGHT = java.util.Map.of(
            "view", CAN_VIEW, "documents", CAN_SUBMIT_DOCUMENTS, "sign", CAN_SIGN,
            "pay", CAN_PAY, "notices", RECEIVES_NOTICES, "pickup", CAN_PICK_UP);

    /** Model relation for an API right ({@code view}, {@code sign}…). */
    public static String ofRight(String right) {
        String r = OF_RIGHT.get(right);
        if (r == null) {
            throw new IllegalArgumentException("Unknown right: " + right);
        }
        return r;
    }

    private Relations() {
    }
}
