package app.mikraal.groups.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Package 08. The member's data (name, surnames, birth date, address, own phone and school if the group asks for it)
 * change by request: the family sends only what changes, with the value it had in front, and the secretary decides
 * each field. The group is the session's active group; permissions are checked here, not only in the BFF.
 */
public interface MemberDataChanges {

    String NAME = "name";
    String SURNAMES = "surnames";
    String BIRTH_DATE = "birthDate";
    String ADDRESS = "address";
    String PHONE = "phone";
    String SCHOOL = "school";
    List<String> FIELDS = List.of(NAME, SURNAMES, BIRTH_DATE, ADDRESS, PHONE, SCHOOL);

    String APPROVE = "approve";
    String REJECT = "reject";

    record Address(String line, String postalCode, String municipality, String province) {
    }

    /** Values of the data. In a change only the listed fields count; a listed one without a value is cleared. */
    record MemberData(String name, String surnames, LocalDate birthDate, Address address, String phone, String school) {
    }

    record NewChange(UUID id, List<String> fields, MemberData before, MemberData value) {
    }

    record Decision(String field, String decision, String reason) {
    }

    record Submitter(UUID personId, String name, String surnames, boolean isMe) {
    }

    record Member(UUID id, String name, String surnames, Families.Section section) {
    }

    /**
     * A request. {@code current} is what the record has now, or had when it was resolved; {@code currentChanged} the
     * fields whose value changed after the family opened the form. The family's view leaves out what is the kraal's.
     */
    record Change(UUID id, String status, Member member, List<String> fields, MemberData before, MemberData current,
                  MemberData value, List<String> currentChanged, List<Decision> decisions, Instant submittedAt,
                  Submitter submittedBy, String capacity, boolean outsideSectionAge, Instant resolvedAt,
                  Submitter resolvedBy, boolean canResolve) {
    }

    record FamilyChanges(List<Change> changeRequests, MemberData current, boolean schoolAsked) {
    }

    record Summary(UUID id, Member member, List<String> fields, Instant submittedAt) {
    }

    /** The current data of a member and the fields with a change pending, for the records of 03. */
    record Current(MemberData data, Set<String> pendingFields, UUID pendingChangeId, boolean outsideSectionAge) {
    }

    FamilyChanges changes(UUID memberId);

    FamilyChanges myChanges();

    Change submit(UUID memberId, NewChange change);

    Change submitMine(NewChange change);

    List<Summary> inbox();

    Change change(UUID id);

    Change resolve(UUID id, List<Decision> decisions);
}
