package app.mikraal.platform.push;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

/**
 * Local {@link PushChannel}: keeps the last pushes in memory, as Mailpit does with the emails, and calls no push service.
 * Local profile only.
 */
public class LocalPushChannel implements PushChannel {

    /** An endpoint whose last part starts like this answers like a browser that is no longer subscribed. */
    public static final String UNREGISTERED_PREFIX = "unregistered";
    private static final int KEPT = 500;

    private final Deque<Push> sent = new ArrayDeque<>();

    @Override
    public synchronized Result send(Push push) {
        String endpoint = push.to().endpoint();
        if (endpoint.startsWith(UNREGISTERED_PREFIX, endpoint.lastIndexOf('/') + 1)) {
            return Result.UNREGISTERED;
        }
        sent.addFirst(push);
        if (sent.size() > KEPT) {
            sent.removeLast();
        }
        return Result.SENT;
    }

    /** Newest first. */
    public synchronized List<Push> to(String endpoint) {
        return new ArrayList<>(sent.stream().filter(p -> p.to().endpoint().equals(endpoint)).toList());
    }
}
