package app.mikraal.platform.context;

import app.mikraal.platform.errors.BusinessError;

/** A group operation is attempted without a group set in the session. Rejected before touching the database. */
public class NoActiveGroup extends BusinessError {

    public NoActiveGroup() {
        super("no-active-group", 409);
    }
}
