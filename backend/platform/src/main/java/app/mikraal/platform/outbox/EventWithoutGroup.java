package app.mikraal.platform.outbox;

/** An event was published without a group. It is recorded in event_errors and the transaction rolls back. */
public class EventWithoutGroup extends IllegalStateException {

    public EventWithoutGroup(String type) {
        super("Event without group: " + type);
    }
}
