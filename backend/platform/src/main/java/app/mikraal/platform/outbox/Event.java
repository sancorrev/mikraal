package app.mikraal.platform.outbox;

import java.util.Objects;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Event published by a module. The type carries module, name and version: {@code access.account-created.v1}.
 * The data is validated against {@code contracts/events/<type>.json} and never carries health data.
 *
 * @param id   event identifier (UUIDv7)
 * @param type versioned type
 * @param data event body, serializable to JSON
 */
public record Event(UUID id, String type, Object data) {

    private static final Pattern TYPE = Pattern.compile("^([a-z]+)\\.([a-z0-9-]+)\\.v([1-9][0-9]*)$");

    public Event {
        Objects.requireNonNull(id);
        Objects.requireNonNull(data);
        if (type == null || !TYPE.matcher(type).matches()) {
            throw new IllegalArgumentException("Invalid event type: " + type);
        }
    }

    public static Event of(String type, Object data) {
        return new Event(app.mikraal.platform.id.Ids.newId(), type, data);
    }

    public int version() {
        Matcher m = TYPE.matcher(type);
        if (!m.matches()) {
            throw new IllegalStateException();
        }
        return Integer.parseInt(m.group(3));
    }

    public String sourceModule() {
        return type.substring(0, type.indexOf('.'));
    }
}
