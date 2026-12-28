package app.mikraal.app.bff.kraal;

import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.pending.ReviewQueueProvider;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 09. The kraal web's summary: what waits for a decision of this person, area by area, joined from every
 * {@link ReviewQueueProvider}. It only composes: each provider counts with the same permissions as its inbox, in its
 * module. An area that fails is named in {@code unavailable} and the rest is shown: never «nothing pending» when it is
 * not known. Kraal API types of its own.
 */
@RestController
class SummaryController {

    private static final Logger log = LoggerFactory.getLogger(SummaryController.class);

    record SummaryInbox(String name, Map<String, String> filter) {
    }

    record SummaryArea(String key, int count, Instant oldestSince, SummaryInbox inbox) {
    }

    record KraalSummary(List<SummaryArea> areas, boolean complete, List<String> unavailable, Instant generatedAt) {
    }

    private final List<ReviewQueueProvider> providers;
    private final Clock clock;

    SummaryController(List<ReviewQueueProvider> providers, Clock clock) {
        this.providers = providers.stream()
                .sorted(Comparator.comparingInt(ReviewQueueProvider::order).thenComparing(ReviewQueueProvider::key)).toList();
        this.clock = clock;
    }

    @GetMapping(path = "/v1/kraal/summary", produces = "application/json")
    KraalSummary summary() {
        // Several inboxes decide with the same permissions: asked once, for this answer only.
        return RequestMemo.during(this::compose);
    }

    private KraalSummary compose() {
        CurrentContext.tenantRequired();
        List<SummaryArea> areas = new ArrayList<>();
        List<String> unavailable = new ArrayList<>();
        for (ReviewQueueProvider provider : providers) {
            Optional<ReviewQueueProvider.Queue> q;
            try {
                q = provider.queue();
            } catch (RuntimeException e) {
                if (e instanceof BusinessError) {
                    throw e;
                }
                // Only the area and the kind of failure: a message could carry personal data.
                log.warn("Review queue {} failed: {}", provider.key(), e.getClass().getSimpleName());
                unavailable.add(provider.key());
                continue;
            }
            q.ifPresent(v -> areas.add(new SummaryArea(provider.key(), v.count(), v.oldestSince(),
                    new SummaryInbox(v.inbox(), v.filter()))));
        }
        return new KraalSummary(areas, unavailable.isEmpty(), unavailable, clock.instant());
    }
}
