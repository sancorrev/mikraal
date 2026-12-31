package app.mikraal.access.api;

/**
 * What the backend asks of the identity provider (D4: still to decide). Only {@code access} uses it; no
 * module knows which one it is. Locally, the Keycloak adapter.
 */
public interface IdentityProvider {

    /** Revokes every session and refresh token of the subject. */
    void closeSessions(String idpSubject);

    /** Ends one session, for every web that shares it: the next one to sign in there identifies themselves. Already over is fine. */
    void closeSession(String sid);

    /** Package 14: deletes the user, with their sessions and second factors. One that no longer exists is fine. */
    void deleteUser(String idpSubject);
}
