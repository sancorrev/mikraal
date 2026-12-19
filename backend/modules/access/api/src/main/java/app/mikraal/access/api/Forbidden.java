package app.mikraal.access.api;

import app.mikraal.platform.errors.BusinessError;

/** The account cannot do this. It does not say whether the object exists. */
public class Forbidden extends BusinessError {

    public Forbidden() {
        super("forbidden", 403);
    }
}
