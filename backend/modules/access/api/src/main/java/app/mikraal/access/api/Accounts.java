package app.mikraal.access.api;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * mikraal account, unique across the whole platform (S1). Except signup, everything acts on the current context's
 * account (the validated session's): an account never reads or changes another's data.
 */
public interface Accounts {

    /**
     * What comes from the validated token and the signup request.
     *
     * @param email          email from the token
     * @param emailVerified  the provider says the email is verified
     */
    record Registration(UUID id, String email, boolean emailVerified, boolean adult, String termsVersion,
                String language) {
    }

    record View(UUID id, String email, String name, String surnames, String phone, String language,
                 String termsVersion, Instant termsAcceptedAt, long version) {
    }

    record SignupResult(View account, boolean created) {
    }

    /** Fields to change; null means "leave as is". */
    record DataChange(String name, String surnames, String phone, String language) {
    }

    record Link(UUID tenantId, UUID personId) {
    }

    /**
     * Creates the account of the provider's subject. Idempotent per subject: if it exists, returns it unchanged.
     * Publishes {@code access.account-created.v1}.
     */
    SignupResult completeRegistration(String idpSubject, Registration registration);

    /** The current context's account; {@link SignupPending} if there is none. */
    View me();

    /** Changes data of the current context's account. */
    View changeMyData(DataChange change);

    /** Current links of the current context's account, in all its groups. */
    List<Link> myLinks();

    /** Whether the current context's account has a current link to that person of that group. */
    boolean hasLink(UUID tenantId, UUID personId);

    /** Closes every session of the current context's account, here and at the identity provider. */
    void closeAllMySessions();

    /** Preferred language of an account, for what is sent outside a request. */
    Optional<String> languageOf(UUID accountId);

    /**
     * Query (package 03): the account linked today to each person of the active group who has one. People without
     * an account do not appear. Requires an active group, and only sees that group.
     */
    java.util.Map<UUID, UUID> accountsOfPeople(java.util.Collection<UUID> people);

    /**
     * Query (package 08): the verified email of each account that has a current link to a person of the active group,
     * to send a reminder from the group. Accounts without a link in the active group do not appear, so a group
     * never reaches another group's families. Never logged.
     */
    java.util.Map<UUID, String> emailsOf(java.util.Collection<UUID> accounts);
}
