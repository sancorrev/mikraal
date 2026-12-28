package app.mikraal.activities.internal;

import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.pending.PendingProvider;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Package 11. What the group says, for the family home (package 09): what is pinned, how much is not read yet, and, as
 * something to do, the announcements that ask to confirm they were read. A confirmation is each guardian's own.
 */
class BoardPendingProvider implements PendingProvider {

    private static final String SCREEN = "announcement";

    private final AnnouncementsJdbc announcements;

    BoardPendingProvider(AnnouncementsJdbc announcements) {
        this.announcements = announcements;
    }

    @Override
    public String key() {
        return "board";
    }

    @Override
    public Snapshot snapshot() {
        if (CurrentContext.tenantId().isEmpty()) {
            return Snapshot.empty();
        }
        AnnouncementsJdbc.Home home = announcements.home();
        List<Pending> pending = new ArrayList<>();
        for (AnnouncementsJdbc.HomeItem a : home.pinned()) {
            if (a.confirm()) {
                a.members().forEach(m -> pending.add(new Pending("reading-confirmation", new Member(m.id(), m.name(), m.isMe()),
                        new Reference(a.id(), a.title()), a.date(), false, false, a.publishedAt(), NOTICES, new Target(SCREEN, a.id()))));
            }
        }
        return new Snapshot(pending, List.of(), new Board(home.pinned().stream().map(a -> new Pinned(a.id(), a.title(), a.date(), a.read(),
                a.members().stream().map(NoticeAudiences.Mine::id).collect(Collectors.toSet()))).toList(), home.unreadNotices()));
    }
}
