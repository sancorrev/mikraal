package app.mikraal.access.api;

import app.mikraal.platform.errors.BusinessError;

/** Creating an account requires confirming adulthood. */
public class AdulthoodNotConfirmed extends BusinessError {

    private static final long serialVersionUID = 1L;

    public AdulthoodNotConfirmed() {
        super("adulthood-not-confirmed", 400);
    }
}
