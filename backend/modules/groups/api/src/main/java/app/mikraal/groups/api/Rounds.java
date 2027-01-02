package app.mikraal.groups.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Package 10, first part. The group coordination plans the next round (dates, a cap per section and the renewal
 * deadline), reviews the section each current member goes to (marking who stays in their section) and opens the
 * renewal. A reduced version of step 6 of the "open a new round" wizard. Before opening, the preview shows how many
 * members and families it touches and which sections would be over their cap. The group is the session's active
 * group; permissions are checked here, not only in the BFF.
 */
public interface Rounds {

    // Status of a round in the API.
    String PLANNED = "planned";
    String OPEN = "open";
    String CLOSED = "closed";
    String CANCELLED = "cancelled";

    // Outcome of a current member in the renewal of a planned round.
    String RENEWS = "renews";
    /** Older than the oldest section (rovers): not in the renewal, the coordination resolves it. */
    String OVER_AGE = "over-age";
    /** No section covers their round age and they do not stay: not in the renewal, the coordination resolves it. */
    String NO_SECTION = "no-section";

    /** @param capacity null for no cap */
    record SectionCapacity(UUID sectionId, Integer capacity) {
    }

    record NewRound(UUID id, String name, LocalDate validFrom, LocalDate validTo, LocalDate renewalDeadline,
                    List<SectionCapacity> sections) {
    }

    /** @param version the one it was read with */
    record RoundChange(Long version, String name, LocalDate validFrom, LocalDate validTo, LocalDate renewalDeadline,
                       List<SectionCapacity> sections) {
    }

    record Person(UUID personId, String name, String surnames) {
    }

    record Capacity(Families.Section section, Integer capacity) {
    }

    /** A section in the preview: its cap, how many would be in it and how many of them stay from the same section. */
    record PreviewSection(Families.Section section, Integer capacity, int expected, int staying, boolean overCapacity) {
    }

    /**
     * A current member in the preview: the round age (start year of the round minus birth year), the section now,
     * the section in the new round (null when out of the renewal) and the outcome.
     */
    record PreviewMember(UUID id, String name, String surnames, int roundAge, Families.Section from, Families.Section to,
                         boolean stays, String outcome) {
    }

    record Preview(List<PreviewSection> sections, List<PreviewMember> members, int renewingMembers, int families,
                   int toResolve, boolean overCapacity) {
    }

    /** @param preview only for a planned round */
    record Round(UUID id, long version, String name, LocalDate validFrom, LocalDate validTo, String status, LocalDate renewalDeadline,
                 Instant renewalOpenedAt, Person renewalOpenedBy, List<Capacity> capacities, Preview preview) {
    }

    /** The group's rounds, newest first, without preview. */
    List<Round> rounds();

    Round create(NewRound round);

    Round round(UUID id);

    /**
     * Only while it is planned and its renewal is not open, and over the version it was read with. Sending again what
     * was already saved returns it unchanged.
     */
    Round change(UUID id, RoundChange change);

    /** Marks or unmarks that a current member stays in their section in that planned round. */
    Round stay(UUID roundId, UUID memberId, boolean stays);

    /**
     * Opens the renewal of a planned round. Idempotent: opening it again returns it unchanged. With a section over
     * its cap it opens only if {@code acceptOverCapacity}.
     *
     * @param version the one it was reviewed with; null not to check it
     */
    Round openRenewal(UUID roundId, Long version, boolean acceptOverCapacity);

    /** Only while it is planned and its renewal is not open. Cancelling it again returns it unchanged. */
    Round cancel(UUID roundId);

    /**
     * Extends the deadline of the renewal that is open (also after it passed or the round started): only to a later
     * day, up to the end of the round. The same day again changes nothing.
     */
    Round extendRenewal(UUID roundId, LocalDate deadline);
}
