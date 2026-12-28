package app.mikraal.access.api;

import app.mikraal.platform.errors.BusinessError;

/** The provider's answer does not open a session: cancelled, expired, already used or not started in this browser. */
public class SignInFailed extends BusinessError {

    private static final long serialVersionUID = 1L;

    public SignInFailed() {
        super("sign-in-failed", 400);
    }
}
