package app.mikraal.groups.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Package 03. The active group's roster for the kraal web. Each person sees their sections; the secretary
 * and the group coordinator, everything.
 */
public interface Roster {

    record HolderStatus(String appState, boolean confirmed) {
    }

    record RosterGuardian(UUID personId, String name, String surnames, String relationship, Integer contactOrder,
                         Set<String> rights, boolean holderDecides, String appState) {
    }

    /** A consent answered "no" in the open round, such as image rights (package 06). */
    record RefusedConsent(UUID documentTypeId, String name) {
    }

    /**
     * {@code pendingDocuments}: mandatory or requested documents not up to date in the open round (package 05).
     * {@code refusedConsents}: consents answered "no" in the open round (package 06).
     */
    record Member(UUID id, String name, String surnames, Families.Section section, boolean adult,
                    HolderStatus holder, List<RosterGuardian> guardians, int pendingDocuments,
                    List<RefusedConsent> refusedConsents) {
    }

    record ChangeDone(UUID guardianId, Set<String> before, Set<String> after, String origin, String reason, UUID byAccountId,
                       Instant in) {
    }

    /**
     * The invitations have addresses: null unless the person manages families. The history has the reasons, which may
     * speak of custody: null unless they manage the member's rights.
     */
    record Details(Member member, LocalDate birthDate, String inGroupSince, List<Invitations.View> invitations,
                 List<ChangeDone> history, MemberDataChanges.Current data, long version) {
    }

    record NewGuardian(UUID id, String name, String surnames, String relationship, Set<String> rights) {
    }

    record ManualRegistration(UUID id, String name, String surnames, LocalDate birthDate, UUID sectionId,
                      List<NewGuardian> guardians) {
    }

    List<Member> list(UUID sectionId, String search, Boolean onlyAdults, boolean onlyPendingDocuments);

    /** 404 {@code not-found} if it does not exist or is outside what the person sees. */
    Details details(UUID memberId);

    /** Group coordinator, with a reason. Removing takes effect before returning. */
    Details changeRights(UUID memberId, UUID guardianPersonId, Set<String> rights, String reason);

    /** Manual registration of a member and their guardians in the open round (secretary or group coordinator). */
    Details register(ManualRegistration registration);
}
