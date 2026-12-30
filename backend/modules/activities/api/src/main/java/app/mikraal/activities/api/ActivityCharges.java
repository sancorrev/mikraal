package app.mikraal.activities.api;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Package 13. What the treasury module needs to know of an activity to ask for its price. A query between modules, for its
 * consumers of events: nothing here is of another group (RLS).
 */
public interface ActivityCharges {

    /** Someone who goes: whoever waits or has not signed owes nothing. */
    record Signup(UUID id, UUID memberId) {
    }

    /** @param signupUntil the last day to sign up; {@code null} if it has none */
    record Charge(UUID activityId, String title, int priceCents, LocalDate signupUntil, LocalDate startDate, List<Signup> accepted) {
    }

    /** Empty if it does not take sign-ups or is no longer on. */
    Optional<Charge> charge(UUID activityId);
}
