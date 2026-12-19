package app.mikraal.platform.outbox;

import java.util.List;
import java.util.UUID;

/** List of groups the event dispatcher walks one by one. Implemented by the groups module. */
public interface GroupSource {

    List<UUID> groupIds();
}
