package app.mikraal.groups.api;

import java.time.LocalDate;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Package 11. Who an automatic notification of the active group is for, and whether there is still something to tell.
 * A query between modules, asked twice: when the event arrives and again when the notification leaves, hours later
 * perhaps. Identifiers and dates only, except the applicant's address, which is only read to send.
 */
public interface NotificationAudiences {

    /** Whoever applied for a place: not linked to the group, so their address is the application's. */
    record Applicant(UUID accountId, String email) {
    }

    /** What is still to be done today: its deadline as it stands now, and by which members. */
    record ToDo(LocalDate deadline, Set<UUID> members) {
    }

    /** Empty if the application is a draft, was withdrawn or is not of the active group. */
    Optional<Applicant> applicant(UUID enrollmentId);

    /** Each account that receives notices about those members (guardian with the right, or holder), and which. */
    Map<UUID, Set<UUID>> families(Collection<UUID> members);

    /**
     * The renewal of that round, if it is open today by its current deadline (it may have been extended).
     *
     * @param members only among these, or null for every member
     */
    Optional<ToDo> renewal(UUID roundId, Collection<UUID> members);

    /** The same for an update period. */
    Optional<ToDo> updatePeriod(UUID periodId, Collection<UUID> members);

    /**
     * Those who still have to deliver or sign that document, or renew one about to expire, with nothing in review.
     *
     * @param members only among these, or null for every member
     */
    Set<UUID> documentToDo(UUID documentTypeId, Collection<UUID> members);

    /** The accounts that coordinate the member's section; the group coordination's if it has nobody. */
    Set<UUID> coordination(UUID memberId);

    /** The accounts of the group coordination. */
    Set<UUID> groupCoordination();

    /** Package 13. Who handles the money of that member's group: its treasury, or the group coordination if it has nobody. */
    Set<UUID> treasury(UUID memberId);

    /** Whether that change of a record is still waiting for the coordination. */
    boolean awaitsCoordination(UUID changeRequestId);

    /** Whether the member's birth date leaves them out of the ages of their section today. */
    boolean outsideSectionAge(UUID memberId);

    /**
     * Package 14: the accounts of whoever answers what the families ask about their data (the secretary and the group
     * coordination), while that request waits for them.
     */
    Set<UUID> rightsDesk(UUID rightsRequestId);

    /** Package 14: that request still waits for the group's answer. */
    boolean awaitsRightsAnswer(UUID rightsRequestId);

    /** Package 14: whoever sent that request, and the family's accounts of the member it is about. */
    Set<UUID> rightsRequestFamily(UUID rightsRequestId);

    /** Package 14: whoever asked for that copy of their data, while it can be downloaded. */
    Set<UUID> dataExport(UUID dataExportId);
}
