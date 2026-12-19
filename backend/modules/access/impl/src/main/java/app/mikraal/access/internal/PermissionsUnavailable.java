package app.mikraal.access.internal;

import app.mikraal.platform.errors.BusinessError;

/** OpenFGA does not respond. It fails closed: without a permission decision nothing is done. */
class PermissionsUnavailable extends BusinessError {

    private final String cause;

    PermissionsUnavailable(String cause) {
        super("permissions-unavailable", 503);
        this.cause = cause;
    }

    String cause() {
        return cause;
    }
}
