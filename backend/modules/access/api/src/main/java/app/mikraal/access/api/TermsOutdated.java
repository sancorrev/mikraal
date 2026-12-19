package app.mikraal.access.api;

import app.mikraal.platform.errors.BusinessError;
import java.util.Map;

/** The accepted terms version is not the current one. */
public class TermsOutdated extends BusinessError {

    private static final long serialVersionUID = 1L;

    public TermsOutdated(String currentVersion) {
        super("terms-outdated", 409, Map.of("currentVersion", currentVersion));
    }
}
