package app.mikraal.access.api;

import app.mikraal.platform.errors.BusinessError;

/** The account has no current link in that group. */
public class NotLinkedToGroup extends BusinessError {

    private static final long serialVersionUID = 1L;

    public NotLinkedToGroup() {
        super("not-linked-to-group", 403);
    }
}
