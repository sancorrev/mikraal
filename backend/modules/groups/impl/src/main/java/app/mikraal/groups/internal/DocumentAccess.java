package app.mikraal.groups.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Forbidden;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.errors.BusinessError;
import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Package 05. Who can do what with a member's documents. Every decision goes to {@link Permissions} (OpenFGA); this
 * class only says which relation each operation needs.
 * <ul>
 *   <li>Family: a current guardian of the member or the adult holder. Seeing needs {@code view} or {@code documents};
 *   delivering needs {@code documents}; opening a medical file needs the right to view health data.</li>
 *   <li>Kraal: the reviewer the document's type named (S55); for medical documents, also {@code view_health}, so the
 *   secretary never opens them.</li>
 * </ul>
 */
class DocumentAccess {

    static final String MEDICAL = "medical";

    private final Reads reads;
    private final Accounts accounts;
    private final Permissions permissions;

    DocumentAccess(Reads reads, Accounts accounts, Permissions permissions) {
        this.reads = reads;
        this.accounts = accounts;
        this.permissions = permissions;
    }

    static UUID account() {
        return CurrentContext.accountId().orElseThrow(Forbidden::new);
    }

    /** People of the account in the active group. Call it before opening the group's transaction. */
    Set<UUID> myPeople() {
        UUID tenant = CurrentContext.tenantRequired();
        Set<UUID> r = new HashSet<>();
        accounts.myLinks().stream().filter(v -> v.tenantId().equals(tenant)).forEach(v -> r.add(v.personId()));
        return r;
    }

    /** Inside the transaction: the person on whose behalf the account acts for the member (themselves if holder). */
    Optional<UUID> familyPerson(UUID account, Set<UUID> me, UUID member) {
        if (reads.holderOf(member).filter(account::equals).isPresent()) {
            return Optional.of(member);
        }
        return reads.guardians(member).stream().map(Reads.CurrentGuardian::guardianId).filter(me::contains).findFirst();
    }

    /** A member who is not the account's (or from another group) answers like a missing one. */
    UUID requireFamily(UUID account, Set<UUID> me, UUID member) {
        return familyPerson(account, me, member).orElseThrow(Reads::notFound);
    }

    void requireSee(UUID account, UUID member) {
        if (!canSee(account, member)) {
            throw new BusinessError("missing-right", 403, Map.of("right", "view"));
        }
    }

    boolean canSee(UUID account, UUID member) {
        return can(account, Relations.CAN_VIEW, member) || can(account, Relations.CAN_SUBMIT_DOCUMENTS, member);
    }

    void requireDeliver(UUID account, UUID member) {
        if (!can(account, Relations.CAN_SUBMIT_DOCUMENTS, member)) {
            throw new BusinessError("missing-right", 403, Map.of("right", "documents"));
        }
    }

    /** Family opening a file: medical needs the right to view health data. */
    boolean familyCanOpen(UUID account, UUID member, String category) {
        return MEDICAL.equals(category) ? can(account, Relations.VIEW_HEALTH, member) : canSee(account, member);
    }

    static String reviewRelation(String reviewer) {
        return switch (reviewer) {
            case "section_coordinator" -> Relations.REVIEW_AS_SECTION_COORDINATOR;
            case "secretary" -> Relations.REVIEW_AS_SECRETARY;
            case "group_coordinator" -> Relations.REVIEW_AS_GROUP_COORDINATOR;
            default -> throw new IllegalArgumentException("Unknown reviewer");
        };
    }

    boolean canReview(UUID account, UUID member, String reviewer, String category) {
        return can(account, reviewRelation(reviewer), member)
                && (!MEDICAL.equals(category) || can(account, Relations.VIEW_HEALTH, member));
    }

    /**
     * The account's reviewable members, by relation, for the inbox and its number in the kraal summary (one query per
     * relation, not per row).
     */
    final class Reviewable {
        private final UUID account;
        private final Map<String, Set<UUID>> cache = new java.util.HashMap<>();

        Reviewable(UUID account) {
            this.account = account;
        }

        boolean can(UUID member, String reviewer, String category) {
            return members(reviewRelation(reviewer)).contains(member)
                    && (!MEDICAL.equals(category) || members(Relations.VIEW_HEALTH).contains(member));
        }

        boolean any() {
            return !members(Relations.REVIEW_AS_SECTION_COORDINATOR).isEmpty() || !members(Relations.REVIEW_AS_SECRETARY).isEmpty();
        }

        Set<UUID> members(String relation) {
            return cache.computeIfAbsent(relation, r -> new HashSet<>(permissions.objectsWith(account, r, "member")));
        }
    }

    Reviewable reviewable(UUID account) {
        return new Reviewable(account);
    }

    /** In a single trip. */
    Set<UUID> which(UUID account, String relation, java.util.Collection<UUID> members) {
        return permissions.membersWith(account, relation, members);
    }

    boolean can(UUID account, String relation, UUID member) {
        return permissions.can(account, relation, FgaObject.member(member));
    }
}
