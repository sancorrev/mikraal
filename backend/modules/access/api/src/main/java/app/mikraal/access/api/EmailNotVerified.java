package app.mikraal.access.api;

import app.mikraal.platform.errors.BusinessError;

/** The account's email is not verified at the identity provider. */
public class EmailNotVerified extends BusinessError {

    private static final long serialVersionUID = 1L;

    public EmailNotVerified() {
        super("email-not-verified", 403);
    }
}
