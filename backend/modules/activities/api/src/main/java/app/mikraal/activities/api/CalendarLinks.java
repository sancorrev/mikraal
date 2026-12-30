package app.mikraal.activities.api;

import java.time.Instant;
import java.util.Optional;

/** Package 12. The link an account keeps the group's calendar with in Google, Apple or Outlook: one per account and group. */
public interface CalendarLinks {

    /** @param token whoever has it sees the calendar: shown only now, never logged */
    record Created(String token, Instant createdAt) {
    }

    /** When mine was created, if there is one. */
    Optional<Instant> mine();

    /** Stops the previous one, if there was. */
    Created create();

    void revoke();

    /**
     * The calendar behind a link, in iCalendar format (RFC 5545), with what its owner can see now. Without a session: empty if
     * the link is not, or no longer, anyone's.
     */
    Optional<String> open(String token);
}
