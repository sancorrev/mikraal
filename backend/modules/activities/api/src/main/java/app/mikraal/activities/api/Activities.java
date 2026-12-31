package app.mikraal.activities.api;

import app.mikraal.platform.language.Language;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

/**
 * Package 12. The group's activities: the kraal prepares and publishes them, and each family sees those of its members. The
 * permissions are checked here, not in the BFF.
 */
public interface Activities {

    String MEETING = "meeting";
    String OUTING = "outing";
    String CAMP = "camp";
    String GENERAL = "general";
    /** Only for the kraal: it never reaches a family. */
    String COUNCIL = "council";

    String DRAFT = "draft";
    String PUBLISHED = "published";
    String CANCELLED = "cancelled";

    /** Who gets a place that is free again: the first who asked for it, or whoever the coordination chooses. */
    String BY_ARRIVAL = "arrival";
    String BY_COORDINATION = "coordination";

    /** By the group's clock. Without {@code startTime}, it takes the whole days. */
    record Dates(LocalDate startDate, LocalTime startTime, LocalDate endDate, LocalTime endTime) {
    }

    // --- Family ---

    /**
     * @param canSignUp     whether the account can act for them here
     * @param signupStatus  one of {@link ActivitySignups}, or null if they never signed up
     * @param authorization whether it is signed, or null if there is nothing to sign
     */
    record CalendarMember(Notices.Member member, boolean canSignUp, String signupStatus, String authorization) {
    }

    /** @param until the last day to sign up, or null if it is until it starts */
    record CalendarSignUp(boolean open, LocalDate until) {
    }

    /**
     * @param signUp  null if it takes no sign-ups
     * @param members of the account, those it is for
     */
    record CalendarActivity(UUID id, long version, String type, String status, String title, boolean allSections,
                            List<Notices.Section> sections, Dates dates, String place, CalendarSignUp signUp,
                            List<CalendarMember> members) {
    }

    record Calendar(ZoneId timeZone, List<CalendarActivity> activities) {
    }

    String CLOSED_CANCELLED = "cancelled";
    String CLOSED_STARTED = "started";
    String CLOSED_DEADLINE = "deadline-passed";

    /**
     * @param closedReason why it is no longer time to sign up, or null if it still is
     * @param freePlaces   null if there is no limit
     * @param full         there is no place, or someone is waiting for it
     * @param instalments  what someone who signs up today would pay and when; empty if it is paid at once
     */
    record SignUp(String closedReason, LocalDate until, int priceCents, List<Instalment> instalments, Integer places, Integer freePlaces, boolean full, String waitlist) {
    }

    String OTHER_SECTION = "other-section";
    String MISSING_RIGHT = "missing-right";

    /**
     * @param called     whether the activity is for them
     * @param reason     why the account cannot sign them up, or null
     * @param whoCanSign names of who can, if they are called
     * @param signup     the one they have or, if it is over, the last; null if they never signed up
     */
    record Called(Notices.Member member, boolean called, boolean canSignUp, String reason, List<String> whoCanSign,
                  ActivitySignups.Signup signup) {
    }

    /** @param signUp null if it takes no sign-ups */
    record Shown(CalendarActivity activity, String description, String whatToBring, ZoneId timeZone, Notices.Sender organizer,
                 SignUp signUp, List<Called> members) {
    }

    /** The exact text to read and sign, with its fingerprint. */
    record Authorization(UUID activityId, UUID versionId, int version, String language, String wording, String text, String sha256,
                         UUID memberId, String memberName, String memberSurnames, boolean canSign, List<String> whoCanSign) {
    }

    /** @param memberId only what is for this member, or null */
    Calendar calendar(LocalDate from, LocalDate to, UUID memberId);

    Shown view(UUID id);

    Authorization authorization(UUID id, UUID memberId, Language language);

    // --- Kraal ---

    /** One of the parts the price is paid in. */
    record Instalment(LocalDate dueDate, int amountCents) {
    }

    /**
     * What is not given takes its default value.
     *
     * @param instalments soonest first; empty if it is paid at once
     */
    record Conditions(LocalDate until, Integer priceCents, List<Instalment> instalments, Integer places, String waitlist, Integer offerHours,
                      String authorizationDetails) {
    }

    /** @param signUp null if it takes no sign-ups */
    record Content(String type, String title, String description, String whatToBring, boolean allSections, List<UUID> sectionIds,
                   Dates dates, String place, Conditions signUp) {
    }

    /** @param signups null while it is a draft or if it takes none */
    record Managed(UUID id, long version, String status, Content content, List<Notices.Section> sections, ZoneId timeZone,
                   Notices.Sender organizer, ActivitySignups.Summary signups, Instant publishedAt, Instant cancelledAt,
                   boolean canManage) {
    }

    /** For whom the account can prepare activities. */
    record ManagesFor(boolean allSections, List<Notices.Section> sections) {
    }

    record Listed(List<Managed> activities, ManagesFor managesFor) {
    }

    record Wordings(String language, String guardian, String adult, String onBehalf) {
    }

    /** @param status only those in this one, or null */
    Listed list(LocalDate from, LocalDate to, String status);

    Managed detail(UUID id);

    /** Idempotent by its id. */
    Managed create(UUID id, Content content);

    Managed edit(UUID id, long version, Content content);

    Managed publish(UUID id, long version);

    /** Or discards it, if it is a draft. */
    Managed cancel(UUID id);

    /** The authorization, as the families will read it or read it now. */
    List<Wordings> wordings(UUID id);

    /** What the authorization says. {@code activityId}: the one being edited, or null. */
    record Unsaved(UUID activityId, String title, Dates dates, String place, String authorizationDetails) {
    }

    /** @param signaturesToRepeat those that count today and would not if it were saved like this */
    record Preview(List<Wordings> texts, int signaturesToRepeat) {
    }

    /** The authorization with what is being written. Saves nothing. */
    Preview preview(Unsaved unsaved);
}
