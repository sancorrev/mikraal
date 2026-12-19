package app.mikraal.platform.encryption;

/** An encrypted field cannot be read: its key was destroyed or the data does not belong to that place. */
public class UnreadableData extends RuntimeException {

    public UnreadableData() {
        super("data-unreadable", null, false, false);
    }
}
