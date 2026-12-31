package app.mikraal.access.internal;

import app.mikraal.access.api.IdentityProvider;

/** Without a provider configured (D4), closing sessions there fails and says so. */
class NoIdentityProvider implements IdentityProvider {

    @Override
    public void closeSessions(String idpSubject) {
        throw notConfigured();
    }

    @Override
    public void closeSession(String sid) {
        throw notConfigured();
    }

    @Override
    public void deleteUser(String idpSubject) {
        throw notConfigured();
    }

    private static IllegalStateException notConfigured() {
        return new IllegalStateException("No identity provider configured (D4)");
    }
}
