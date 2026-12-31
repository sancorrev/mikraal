package app.mikraal.groups.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import app.mikraal.platform.personaldata.Retention;

/**
 * Package 14. What a family asks the group about its data: leaving the group, or having the data deleted. The group
 * decides, with a legal term. An accepted withdrawal is handled as any other; an accepted erasure deletes, once it takes
 * effect, everything the retention does not say is kept.
 */
public interface RightsRequests {

    String WITHDRAWAL = "withdrawal";
    String ERASURE = "erasure";

    String SUBMITTED = "submitted";
    String ACCEPTED = "accepted";
    String REJECTED = "rejected";
    String CANCELLED = "cancelled";
    String COMPLETED = "completed";

    record Person(UUID id, String name, String surnames, boolean isMe) {
    }

    // --- Family ---

    record PrivacyPerson(Person person, boolean inGroup, LocalDate lastDay, boolean canAsk, List<String> whoCanAsk, UUID openRequestId) {
    }

    record Privacy(int answerWithinMonths, int copyAvailableHours, boolean draft, List<Retention.Rule> retention, List<PrivacyPerson> people) {
    }

    record FamilyRequest(UUID id, String kind, String status, Person member, Instant submittedAt, boolean submittedByMe, String submittedByName,
                         LocalDate answerBy, Instant resolvedAt, LocalDate lastDay, String reason, boolean canCancel) {
    }

    Privacy privacy();

    List<FamilyRequest> mine();

    FamilyRequest send(UUID id, UUID memberId, String kind);

    FamilyRequest cancel(UUID id);

    // --- Kraal ---

    /** @param member null once their data were deleted */
    record Request(UUID id, String kind, String status, Rounds.Person member, Families.Section section, Instant submittedAt,
                   Rounds.Person submittedBy, LocalDate answerBy, boolean overdue, Instant resolvedAt) {
    }

    record Page(List<Request> requests, boolean hasMore) {
    }

    record Guardian(Rounds.Person person, String relationship, boolean asked) {
    }

    record Step(String status, Instant at, Rounds.Person by) {
    }

    record Detail(Request request, boolean inGroup, LocalDate lastDay, String reason, List<Guardian> guardians, List<Step> history) {
    }

    Page list(String status, UUID before);

    Detail detail(UUID id);

    Detail accept(UUID id, LocalDate lastDay);

    Detail reject(UUID id, String reason);

    record Kept(Retention.Category category, LocalDate until, boolean erase) {
    }

    record Closes(int payments, int signups, int openRequests, int kraalAccess) {
    }

    record WithdrawalSummary(UUID memberId, Families.Section section, LocalDate lastDay, LocalDate firstPossibleDay, LocalDate lastPossibleDay,
                             boolean alreadyWithdrawn, Closes closes, List<Kept> keeps, boolean draft) {
    }

    WithdrawalSummary withdrawalSummary(UUID memberId, LocalDate lastDay);

    // --- By itself ---

    /** @param told requests about to pass their term @param completed done @param failed that stopped halfway */
    record Review(int told, int completed, int failed) {
    }

    /** In every group: tells about the terms, completes what is accepted and deletes identities whose term is over. */
    Review review();
}
