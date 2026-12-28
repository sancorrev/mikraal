package app.mikraal.platform.navigation;

/**
 * A list a destination of the kraal web's menu opens. Each area declares its own as a bean in its module, next to the
 * operation that serves that list and with its same entry: a new area comes in without touching the others. A destination
 * can have several lists (an inbox of enrollments and of changes): it is offered to whoever can open any of them.
 *
 * @param key   stable name of the destination: {@code applications}, {@code roster}…
 * @param order position in the menu
 */
public record Destination(String key, int order, Entry entry) {
}
