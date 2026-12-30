package app.mikraal.platform.context;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Who acts and in which group. Always comes from the validated session (or the system, for the event
 * dispatcher), never from a request parameter.
 *
 * @param accountId  acting account; null for system processes or requests without an account
 * @param tenantId   active group; null if no group is set yet
 * @param onBehalfOf position or link on whose behalf it acts (for example, {@code position:secretary}); may be null
 * @param signedInAt when the person last proved who they are, as the identity provider says; null if it does not say it or
 *                   nobody is signed in
 */
public record Context(UUID accountId, UUID tenantId, String onBehalfOf, Instant signedInAt) {

    public static final String SYSTEM = "system";

    public Context(UUID accountId, UUID tenantId, String onBehalfOf) {
        this(accountId, tenantId, onBehalfOf, null);
    }

    public static Context system(UUID tenantId) {
        return new Context(null, tenantId, SYSTEM);
    }

    public static Context ofAccount(UUID accountId, UUID tenantId) {
        return new Context(accountId, tenantId, null);
    }

    public Optional<UUID> tenant() {
        return Optional.ofNullable(tenantId);
    }

    public Optional<UUID> account() {
        return Optional.ofNullable(accountId);
    }

    public Context onBehalfOf(String positionOrLink) {
        return new Context(accountId, tenantId, positionOrLink, signedInAt);
    }
}
