package app.mikraal.access.api;

import app.mikraal.platform.errors.BusinessError;

/** The person has signed in at the provider but has not completed the mikraal signup yet. */
public class SignupPending extends BusinessError {

    private static final long serialVersionUID = 1L;

    public SignupPending() {
        super("signup-pending", 404);
    }
}
