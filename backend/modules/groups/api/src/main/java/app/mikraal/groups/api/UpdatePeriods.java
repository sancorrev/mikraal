package app.mikraal.groups.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Package 08, second part. The group asks the families, all or those of some sections, to review their data before a
 * day. "Everything stays the same" is a complete answer, block by block; the changes go through their own path. Not
 * answering only brings reminders: it blocks nothing. The group is the session's active group; permissions are checked
 * here, not only in the BFF.
 */
public interface UpdatePeriods {

    String DATA = "data";
    String GUARDIANS = "guardians";
    String DOCUMENTS = "documents";
    String HEALTH = "health";
    List<String> BLOCKS = List.of(DATA, GUARDIANS, DOCUMENTS, HEALTH);

    String UNCHANGED = "unchanged";
    String CHANGED = "changed";
    /** Only of the health block, and only decided here: left as it was with nothing in the record. */
    String NOT_FILLED = "not-filled";

    /**
     * The answer of each block: {@link #UNCHANGED} or {@link #CHANGED}; health, once kept, also {@link #NOT_FILLED}. It is
     * null for whoever cannot view the health record.
     */
    record Blocks(String data, String guardians, String documents, String health) {
    }

    record NewPeriod(UUID id, List<UUID> sectionIds, LocalDate deadline, String message) {
    }

    record MemberAnswer(UUID memberId, Blocks blocks) {
    }

    record NewConfirmation(UUID id, List<MemberAnswer> confirmations) {
    }

    record Person(UUID personId, String name, String surnames, boolean isMe) {
    }

    record Member(UUID id, String name, String surnames, Families.Section section) {
    }

    record Confirmation(Blocks blocks, Instant confirmedAt, Person confirmedBy, String capacity) {
    }

    /** A member of the family in a period, as this account sees it. */
    record FamilyMember(Member member, boolean isMe, boolean canConfirm, boolean healthOpened, Confirmation confirmation) {
    }

    record FamilyPeriod(UUID id, String message, LocalDate deadline, Instant openedAt, List<FamilyMember> members) {
    }

    record Period(UUID id, List<Families.Section> sections, LocalDate deadline, String message, Instant openedAt,
                  Person openedBy, boolean open, Instant closedAt, int responded, int pending) {
    }

    record Responded(Member member, Confirmation confirmation) {
    }

    record Pending(Member member, Instant lastRemindedAt) {
    }

    record Tracking(Period period, List<Responded> responded, List<Pending> pending, int remindableFamilies) {
    }

    record ReminderResult(int reminded, int alreadyRemindedToday) {
    }

    // --- Family ---

    List<FamilyPeriod> myPeriods();

    FamilyPeriod confirm(UUID periodId, NewConfirmation confirmation);

    // --- Kraal ---

    Period open(NewPeriod period);

    List<Period> periods();

    Tracking tracking(UUID periodId);

    /** @param memberIds only these pending members; null for all */
    ReminderResult remind(UUID periodId, List<UUID> memberIds);

    Period close(UUID periodId);
}
