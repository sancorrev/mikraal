package app.mikraal.activities.internal;

import static app.mikraal.activities.api.Announcements.DRAFT;
import static app.mikraal.activities.api.Announcements.PUBLISHED;
import static app.mikraal.activities.api.Announcements.SCHEDULED;
import static app.mikraal.activities.api.Announcements.WITHDRAWN;

import app.mikraal.platform.errors.BusinessError;
import java.util.Map;
import java.util.Set;

/**
 * Package 11. States of an announcement and their transitions. Any other is rejected on the server.
 * <pre>
 * draft → scheduled | published | withdrawn
 * scheduled → scheduled (another time) | published | withdrawn
 * published → withdrawn
 * </pre>
 * {@code withdrawn} is final: the families saw it go.
 */
final class AnnouncementStateMachine {

    static final Map<String, Set<String>> TRANSITIONS = Map.of(
            DRAFT, Set.of(SCHEDULED, PUBLISHED, WITHDRAWN),
            SCHEDULED, Set.of(SCHEDULED, PUBLISHED, WITHDRAWN),
            PUBLISHED, Set.of(WITHDRAWN),
            WITHDRAWN, Set.of());

    private AnnouncementStateMachine() {
    }

    static boolean allowed(String from, String to) {
        return TRANSITIONS.getOrDefault(from, Set.of()).contains(to);
    }

    /** From {@code published}, publishing again changes nothing and is answered before getting here. */
    static void check(String from, String to) {
        if (WITHDRAWN.equals(from)) {
            throw new BusinessError("announcement-withdrawn", 409);
        }
        if (!allowed(from, to)) {
            throw new IllegalStateException("Announcement transition not allowed: " + from + " to " + to);
        }
    }
}
