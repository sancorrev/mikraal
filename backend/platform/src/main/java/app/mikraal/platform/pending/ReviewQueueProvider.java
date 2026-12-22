package app.mikraal.platform.pending;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;

/**
 * Package 09. What is waiting for a decision of the current account in one area of the kraal web (an inbox), computed
 * from the real state with the same permissions as that inbox. The kraal BFF joins every provider in the summary.
 *
 * <p>A provider answers for the current context's account in its active group. It checks its own permissions: an
 * area the account cannot decide answers {@link Optional#empty()} (it is not a zero). It counts without loading rows
 * and carries no content: a number, a date and where the inbox is.
 */
public interface ReviewQueueProvider {

    /** Stable name of the area, also shown when it fails: {@code enrollments}, {@code documents}… */
    String key();

    /** Position in the summary: areas are always listed in the same order. */
    int order();

    /** Empty if the account decides nothing in this area. */
    Optional<Queue> queue();

    /**
     * @param inbox the inbox that lists them ({@code documents}, {@code health}…)
     * @param filter the query parameters that filter that inbox, such as {@code status=submitted}
     */
    record Queue(int count, Instant oldestSince, String inbox, Map<String, String> filter) {
    }
}
