package app.mikraal.activities.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Forbidden;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.CurrentContext;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Package 12. Whose activities an account follows, by the rights it has when it asks. Always before opening the
 * transaction, and in a single trip to the permissions (S187).
 */
class ActivityFollowers {

    /** The members of the account it follows. Whoever is in no section today is called to nothing. */
    record Follower(UUID account, List<NoticeAudiences.Mine> members, Set<UUID> canSign) {
        UUID[] sections() {
            return members.stream().map(NoticeAudiences.Mine::sectionId).filter(Objects::nonNull).distinct().toArray(UUID[]::new);
        }

        UUID[] memberIds() {
            return members.stream().map(NoticeAudiences.Mine::id).toArray(UUID[]::new);
        }

        /** @param signedUp whoever goes to it is still called, even if they are in another section since */
        List<NoticeAudiences.Mine> calledTo(ActivityData.Row a, Set<UUID> signedUp) {
            return members.stream().filter(m -> a.isFor(m.sectionId()) || signedUp.contains(m.id())).toList();
        }

        /** Only for one of them; empty if the account does not follow that one. */
        Optional<Follower> only(UUID member) {
            List<NoticeAudiences.Mine> one = members.stream().filter(m -> m.id().equals(member)).toList();
            return one.isEmpty() ? Optional.empty() : Optional.of(new Follower(account, one, canSign));
        }
    }

    private final NoticeAudiences groups;
    private final Permissions permissions;

    ActivityFollowers(NoticeAudiences groups, Permissions permissions) {
        this.groups = groups;
        this.permissions = permissions;
    }

    Follower me() {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        CurrentContext.tenantRequired();
        List<NoticeAudiences.Mine> mine = groups.mine();
        Set<Permissions.Check> yes = permissions.allowed(account, mine.stream().map(m -> FgaObject.member(m.id())).flatMap(m ->
                java.util.stream.Stream.of(new Permissions.Check(Relations.FOLLOW_ACTIVITIES, m), new Permissions.Check(Relations.CAN_SIGN, m)))
                .toList());
        return new Follower(account, mine.stream().filter(m -> has(yes, Relations.FOLLOW_ACTIVITIES, m)).toList(),
                mine.stream().filter(m -> has(yes, Relations.CAN_SIGN, m)).map(NoticeAudiences.Mine::id)
                        .collect(java.util.stream.Collectors.toSet()));
    }

    private static boolean has(Set<Permissions.Check> yes, String relation, NoticeAudiences.Mine m) {
        return yes.contains(new Permissions.Check(relation, FgaObject.member(m.id())));
    }
}
