package app.mikraal.groups.api;

import app.mikraal.platform.language.Language;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Package 12. The authorization of an activity: a text to read and sign like those of {@link Signatures}, with the same
 * evidence, written from the group's template with what the activity is. Only for the activities module, which has already
 * decided who can prepare the activity and who it is for; whoever signs is decided here.
 */
public interface ActivityAuthorizations {

    /**
     * What the family authorizes. Times by the group's clock, or null if it takes the whole days.
     *
     * @param details what is particular of this activity, or null
     */
    record Terms(String title, LocalDate startDate, LocalTime startTime, LocalDate endDate, LocalTime endTime, String place,
                 String details) {
    }

    /** @param lowestValid whoever signed an earlier version than this one has to sign again */
    record Version(UUID id, int number, int lowestValid) {
    }

    /** As the families would read it, in every language the template has. Saves nothing. */
    List<DocumentReview.Wordings> preview(Terms terms);

    /**
     * Publishes the text the families read from now on. With the same terms as the last one, that one is returned: it can
     * be asked again without fear.
     *
     * @param signAgain whether what was authorized changed, so a signature of an earlier version no longer counts
     */
    Version publish(UUID activityId, Terms terms, boolean signAgain);

    /** A published version, in every language it has. */
    List<DocumentReview.Wordings> wordings(UUID versionId);

    /** For whoever follows the activities of the member, in the request's language or its fallback. */
    Signatures.Text text(UUID activityId, UUID versionId, UUID memberId, Language language);

    /**
     * Signs it for one or several members, like any other text of {@link Signatures}: all or nothing, idempotent by the id of
     * each signature, and only by whoever can sign for them. {@code versionId}: the one the activity has now; whoever read
     * another gets {@code text-version-outdated}.
     */
    List<Signatures.Signature> sign(UUID activityId, UUID versionId, Signatures.NewSignatures signed);

    /** The names of who can sign for each of those members today. */
    Map<UUID, List<String>> whoCanSign(Collection<UUID> members);
}
