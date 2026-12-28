package app.mikraal.groups.internal;

import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.db.ModuleDb;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;

/**
 * Package 09. What the areas of the family home look at first, in a single transaction. The home is slow because of the
 * times it waits for a connection of the module, not because of its queries: one turn here instead of one per area, and
 * each area then opens its own only if it has something to compute.
 *
 * <p>Every read is one of an area, which finds it in the {@link RequestMemo} or does it itself.
 */
class HomeReads {

    private static final Logger LOG = LoggerFactory.getLogger(HomeReads.class);

    private final ModuleDb db;
    private final Reads reads;
    private final GroupsJdbc groups;

    HomeReads(ModuleDb db, Reads reads, GroupsJdbc groups) {
        this.db = db;
        this.reads = reads;
        this.groups = groups;
    }

    /** The account's people in the group, leaving the rest remembered for the areas. */
    List<Reads.Mine> people(UUID account, Set<UUID> me) {
        try {
            return db.tx().readOnly(() -> {
                List<Reads.Mine> mine = reads.mine(account, me);
                groups.name(CurrentContext.tenantRequired());
                for (Reads.SentRequests kind : Reads.SentRequests.values()) {
                    reads.anySent(kind, account, me);
                }
                EnrollmentsJdbc.inbox(db, account);
                RoundsJdbc.renewalToAnswer(db, reads);
                UpdatePeriodsJdbc.open(db, reads);
                return mine;
            });
        } catch (DataAccessException e) {
            // One area cannot be read: it must not take the others down. Each one tries on its own and tells if it fails.
            LOG.warn("The reads of the home could not be done together: {}", e.getClass().getSimpleName());
            return db.tx().readOnly(() -> reads.mine(account, me));
        }
    }
}
