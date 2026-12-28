package app.mikraal.groups.internal;

import app.mikraal.groups.api.Groups;
import app.mikraal.groups.api.HomeReadAhead;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.db.ModuleDb;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.transaction.CannotCreateTransactionException;

/**
 * Package 09. What the family home looks at first, in a single transaction. The home is slow because of the times it waits
 * for a connection of the module, not because of its queries: one turn here instead of one per area, and each area then
 * opens its own only if it has something to compute.
 *
 * <p>The account's people and the group's name are for every home; the rest is each area's {@link HomeFirstRead}, and this
 * class knows none of them. Whoever needs a read finds it in the {@link RequestMemo} or does it itself.
 */
class HomeReads implements HomeReadAhead {

    private static final Logger LOG = LoggerFactory.getLogger(HomeReads.class);

    private final ModuleDb db;
    private final Reads reads;
    private final Groups groups;
    private final DocumentAccess access;
    private final List<HomeFirstRead> areas;

    HomeReads(ModuleDb db, Reads reads, Groups groups, DocumentAccess access, List<HomeFirstRead> areas) {
        this.db = db;
        this.reads = reads;
        this.groups = groups;
        this.access = access;
        this.areas = List.copyOf(areas);
    }

    @Override
    public void readAhead() {
        UUID account = DocumentAccess.account();
        if (CurrentContext.tenantId().isEmpty()) {
            return;
        }
        Set<UUID> me = access.myPeople();
        try {
            db.tx().readOnly(() -> {
                reads.mine(account, me);
                groups.name(CurrentContext.tenantRequired());
                areas.forEach(a -> a.firstRead(account, me));
                return null;
            });
        } catch (CannotCreateTransactionException e) {
            // No connection for anyone: trying again area by area would only wait longer.
            throw e;
        } catch (RuntimeException e) {
            // One area cannot be read: it must not take the others down. Each one tries on its own and tells if it fails.
            LOG.warn("The reads of the home could not be done together: {}", e.getClass().getSimpleName());
        }
    }
}
