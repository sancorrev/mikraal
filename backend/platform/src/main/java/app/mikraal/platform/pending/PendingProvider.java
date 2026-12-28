package app.mikraal.platform.pending;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Package 09. What a family has to do, and what it sent and the group has not resolved yet, computed from the real
 * state of one area of the backend. Every module that has something for the family exposes it with this same
 * interface and the family BFF joins them: nothing is created or ticked off by hand.
 *
 * <p>A provider answers for the current context's account, in its active group (or without one: then only what does
 * not depend on a group, such as the account's enrollments). It checks its own permissions: an item only appears to
 * whoever can act on it, and {@link Pending#requiredRight()} says which guardian right that is, so the BFF can check
 * it again. Items carry identifiers, names and dates only: never health data nor any other content.
 */
public interface PendingProvider {

    /** Guardian rights an item can require (as in the family API). */
    String VIEW = "view";
    String DOCUMENTS = "documents";
    String SIGN = "sign";
    String PAY = "pay";
    String NOTICES = "notices";
    /** For an item that only its owner sees (an enrollment draft of the account): no guardian right applies. */
    String OWNER = "owner";

    /** Stable name, shown to the app when the provider fails: {@code documents}, {@code health}… */
    String key();

    Snapshot snapshot();

    /** A person an item is about. {@code id} is null for the child of an enrollment, who is not a member yet. */
    record Member(UUID id, String name, boolean isMe) {
    }

    /** What the item is about: a document type, an enrollment application… */
    record Reference(UUID id, String name) {
    }

    /** Where the row leads in the app. {@code referenceId}: the document type or the application. */
    record Target(String screen, UUID referenceId) {
    }

    record Pending(String kind, Member member, Reference reference, LocalDate deadline, boolean overdue,
                   boolean mandatory, Instant since, String requiredRight, Target target) {
    }

    record InReview(String kind, Member member, Reference reference, Instant since, String requiredRight,
                    Target target) {
    }

    /**
     * What the group says (package 11), already limited to the members whose notices the account receives.
     *
     * @param pinned        announcements still pinned, soonest first
     * @param unreadNotices per notice not read yet, the members it is about
     */
    record Board(List<Pinned> pinned, List<Set<UUID>> unreadNotices) {
    }

    record Pinned(UUID id, String title, LocalDate date, boolean read, Set<UUID> members) {
    }

    /** @param board null in every provider but the board's */
    record Snapshot(List<Pending> pending, List<InReview> inReview, Board board) {
        public Snapshot(List<Pending> pending, List<InReview> inReview) {
            this(pending, inReview, null);
        }

        public static Snapshot empty() {
            return new Snapshot(List.of(), List.of());
        }
    }
}
