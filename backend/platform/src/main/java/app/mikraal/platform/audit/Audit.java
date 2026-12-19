package app.mikraal.platform.audit;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.id.Ids;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.UUID;

/**
 * Insert-only audit in {@code platform.audit}: who (account), on behalf of which position or
 * link, which data, about whom, when and why. Written in its own transaction: the access is
 * recorded even if the operation fails afterwards.
 */
public class Audit {

    private final ModuleDb platform;
    private final Clock clock;

    public Audit(ModuleDb platform, Clock clock) {
        this.platform = platform;
        this.clock = clock;
    }

    /**
     * @param data      which data, for example {@code health.record}
     * @param action    {@code read}, {@code update}, {@code export}…
     * @param subjectId person the data belongs to
     * @param reason    stated reason or reason code; never the data
     */
    public UUID register(String data, String action, UUID subjectId, String reason) {
        Context ctx = CurrentContext.get().orElseThrow(() -> new IllegalStateException("Audit without context"));
        UUID tenant = CurrentContext.tenantRequired();
        UUID id = Ids.newId();
        platform.tx().inGroupNew(() -> platform.jdbc()
                .sql("""
                     insert into audit (id, tenant_id, account_id, on_behalf_of, data, action, subject_id, reason, occurred_at)
                     values (?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                .params(id, tenant, ctx.accountId(), ctx.onBehalfOf(), data, action, subjectId, reason,
                        Timestamp.from(clock.instant()))
                .update());
        return id;
    }
}
