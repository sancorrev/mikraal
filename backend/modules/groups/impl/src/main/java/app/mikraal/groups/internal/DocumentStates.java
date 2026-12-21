package app.mikraal.groups.internal;

import app.mikraal.groups.api.Documents;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Package 05. The state of a document (member x type x round), computed and never stored. Pure: the day is the
 * group's ({@link Reads#today()}), so on the expiry day in the group's time zone the document is already expired
 * without anyone touching it.
 */
final class DocumentStates {

    /** Days before the expiry date in which a document is "expiring soon" (S56). */
    static final int EXPIRING_SOON_DAYS = 30;

    /** What matters of the approved version. */
    record Version(String validity, UUID roundId, LocalDate expiresOn) {
    }

    private DocumentStates() {
    }

    /** The version, if it still counts: one valid only for a round does not count in the next one. */
    static boolean counts(Version v, UUID currentRound) {
        return v != null && !("round".equals(v.validity()) && !v.roundId().equals(currentRound));
    }

    static String status(Version v, UUID currentRound, boolean openRequest, LocalDate today) {
        if (!counts(v, currentRound)) {
            return openRequest ? Documents.IN_REVIEW : Documents.MISSING;
        }
        if (v.expiresOn() != null) {
            if (!today.isBefore(v.expiresOn())) {
                return Documents.EXPIRED;
            }
            if (!today.plusDays(EXPIRING_SOON_DAYS).isBefore(v.expiresOn())) {
                return Documents.EXPIRING_SOON;
            }
        }
        return Documents.UP_TO_DATE;
    }

    static boolean upToDate(String status) {
        return Documents.UP_TO_DATE.equals(status) || Documents.EXPIRING_SOON.equals(status);
    }

    static boolean actionNeeded(String status, boolean counts) {
        return counts && (Documents.MISSING.equals(status) || Documents.EXPIRED.equals(status));
    }

    /** Order of the list: first what needs action. */
    static int rank(String status, boolean counts, boolean anything) {
        if (actionNeeded(status, counts)) {
            return 0;
        }
        if (counts && !Documents.UP_TO_DATE.equals(status)) {
            return 1;
        }
        if (counts) {
            return 2;
        }
        return anything ? 3 : 4;
    }
}
