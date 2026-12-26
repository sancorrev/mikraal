package app.mikraal.groups.api;

import app.mikraal.platform.language.Language;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Package 10, second part. A family that is already in the group renews its children for the next round, step by step
 * and over several days; the other guardian (or the holder, from 18 to 21) can go on with the same renewal. The kraal
 * follows it by section. The group is the session's active group; permissions are checked here, not only in the BFF.
 */
public interface Renewals {

    // Status of a member in a renewal. PENDING is not stored: it is the absence of a row.
    String PENDING = "pending";
    String IN_PROGRESS = "in_progress";
    String COMPLETED = "completed";
    String NOT_CONTINUING = "not_continuing";
    /** Only in the tracking: the withdrawal was already handled ({@link Withdrawals}). */
    String WITHDRAWN = "withdrawn";

    // Steps, in the order of the app.
    String DECISION = "decision";
    String DATA = "data";
    String HEALTH = "health";
    String DOCUMENTS = "documents";
    String CONSENTS = "consents";
    String SUMMARY = "summary";
    List<String> STEPS = List.of(DECISION, DATA, HEALTH, DOCUMENTS, CONSENTS);

    // Answers.
    String CONTINUES = "continues";
    String NOT_CONTINUING_ANSWER = "not-continuing";
    String UNCHANGED = "unchanged";
    String CHANGED = "changed";
    String REVIEWED = "reviewed";
    String LATER = "later";

    record Person(UUID id, String name, String surnames) {
    }

    /** Who did something, in what capacity (guardian, holder, on-behalf) and when. */
    record Actor(String name, boolean isMe, String capacity, Instant at) {
    }

    record Step(String answer, UUID changeRequestId, Actor by) {
    }

    /** The steps saved; null when not done. */
    record Steps(Step decision, Step data, Step health, Step documents) {
    }

    /** A read-and-sign text of the new round, with the answer that counts in it (null if none). */
    record Consent(UUID documentTypeId, String name, String answerKind, boolean mandatory, UUID versionId, String wording,
                   String answer, Actor by) {
    }

    record Text(UUID versionId, String wording, String language, String text, String sha256) {
    }

    /** @param withdrawn the group handled the withdrawal: nothing can be saved any more */
    record Member(Person member, boolean isMe, Families.Section from, Families.Section to, String status,
                  String currentStep, long version, Steps steps, List<Consent> consents, List<String> missing,
                  boolean canAct, boolean canSign, boolean canAnswerHealth, boolean healthOpened, List<String> whoCanSign,
                  List<UUID> sharedWith, Instant completedAt, Actor completedBy, boolean withdrawn) {
    }

    record Renewal(UUID roundId, String roundName, LocalDate validFrom, LocalDate validTo, LocalDate deadline, boolean open,
                   Instant openedAt, List<Member> members, List<Text> texts) {
    }

    record NewSignature(UUID id, UUID versionId, String language, String wording, String sha256, String answer) {
    }

    record StepAnswer(Long version, String step, String answer, UUID changeRequestId, List<NewSignature> signatures,
                      String appVersion) {
    }

    record Counts(int renewed, int inProgress, int notStarted, int notContinuing, int withdrawn) {
    }

    /**
     * @param decidedAt      when they said they do not continue; only while not continuing
     * @param lastDay        only for withdrawn members
     * @param lastRemindedAt last reminder to any of their accounts; only for whoever did not finish
     */
    record TrackedMember(UUID id, String name, String surnames, Families.Section from, String status, Instant updatedAt,
                         Instant completedAt, Instant decidedAt, LocalDate lastDay, Instant lastRemindedAt) {
    }

    record TrackedSection(Families.Section section, Counts counts, List<TrackedMember> members) {
    }

    /** @param remindableAccounts accounts a reminder to everyone would email now; null for the secretary */
    record Tracking(UUID roundId, String roundName, LocalDate renewalDeadline, Instant renewalOpenedAt, boolean fullView,
                    Counts totals, Integer remindableAccounts, List<TrackedSection> sections) {
    }

    record ReminderResult(int reminded, int alreadyRemindedToday) {
    }

    // --- Family ---

    /** The renewal open in the active group for the account's members, or null if there is none. */
    Renewal mine(Language language);

    Member save(UUID memberId, StepAnswer answer);

    Member complete(UUID memberId);

    // --- Kraal ---

    /** @param status only the members with that status in the lists (the counts are always whole); null for all */
    Tracking tracking(UUID roundId, String status);

    /**
     * A generic email to the families that did not finish, at most one a day per account and round. Whoever does not
     * continue already answered and is never reminded.
     *
     * @param memberIds only these members; null for all
     */
    ReminderResult remind(UUID roundId, List<UUID> memberIds);
}
