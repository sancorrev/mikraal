package app.mikraal.platform.push;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

/** Local {@link PushChannel}: keeps the last pushes in memory, as Mailpit does with the emails. Local profile only. */
public class LocalPushChannel implements PushChannel {

    /** A token with this prefix answers like a phone that uninstalled the app. */
    public static final String UNREGISTERED_PREFIX = "unregistered";
    private static final int KEPT = 500;

    private final Deque<Push> sent = new ArrayDeque<>();

    @Override
    public synchronized Result send(Push push) {
        if (push.token().startsWith(UNREGISTERED_PREFIX)) {
            return Result.UNREGISTERED;
        }
        sent.addFirst(push);
        if (sent.size() > KEPT) {
            sent.removeLast();
        }
        return Result.SENT;
    }

    /** Newest first. */
    public synchronized List<Push> to(String token) {
        return new ArrayList<>(sent.stream().filter(p -> p.token().equals(token)).toList());
    }
}
