package app.mikraal.groups.api;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Package 04. Finding a group and telling it you are already in it. This is the only thing an account sees of a group it
 * does not belong to: the public profile, which comes from a projection with only the public fields.
 */
public interface PublicGroups {

    record PublicSection(String type, String name, int minAge, int maxAge) {
    }

    /** Exactly the public fields. Never addresses, schedules, scouters, number of members or places. */
    record PublicProfile(UUID id, String name, String town, boolean enrollmentOpen, String roundName,
                        List<PublicSection> sections) {
    }

    record Page(List<PublicProfile> groups, int page, boolean hasMore) {
    }

    record LinkRequest(UUID id, UUID groupId, String linkCode, String name, String surnames,
                             LocalDate birthDate) {
    }

    /** Verified, searchable groups. At least 3 letters, accent-insensitive. */
    Page search(String text, int page);

    /** 404 if not searchable, not verified or missing: indistinguishable. */
    PublicProfile details(UUID groupId);

    /** 404 if the code does not exist, was renewed or the group is not verified. */
    PublicProfile byLink(String code);

    /** "I'm already in this group". Responds the same whether the member exists or not: it does not look them up. */
    UUID requestLink(LinkRequest request);
}
