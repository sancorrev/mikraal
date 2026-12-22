package app.mikraal.platform.audit;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.id.Ids;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Insert-only audit in {@code platform.audit}: who (account), on behalf of which position or
 * link, which data, about whom, when and why. Written in its own transaction: the access is
 * recorded even if the operation fails afterwards.
 */
public class Audit {

    /** One recorded access, without the reason. */
    public record Entry(UUID id, UUID accountId, String onBehalfOf, String action, Instant occurredAt) {
    }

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

    /**
     * The accesses to some data about a person in the active group, newest first: so that a family can see who opened
     * their child's health record. Only the active group's rows (RLS).
     */
    public List<Entry> entries(UUID subjectId, String data, String action) {
        CurrentContext.tenantRequired();
        return platform.tx().inGroup(() -> platform.jdbc()
                .sql("""
                     select id, account_id, on_behalf_of, action, occurred_at from audit
                     where subject_id = ? and data = ? and action = ? order by occurred_at desc, id desc limit 500""")
                .params(subjectId, data, action)
                .query((rs, n) -> new Entry(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3),
                        rs.getString(4), rs.getTimestamp(5).toInstant()))
                .list());
    }

    /**
     * Whether an account did that action on some data about a person of the active group since a moment: so that a
     * family says the health record is unchanged only after opening it (package 08).
     */
    public boolean done(UUID accountId, UUID subjectId, String data, String action, Instant since) {
        CurrentContext.tenantRequired();
        return platform.tx().inGroup(() -> platform.jdbc()
                .sql("""
                     select exists (select 1 from audit where account_id = ? and subject_id = ? and data = ? and action = ?
                                    and occurred_at >= ?)""")
                .params(accountId, subjectId, data, action, Timestamp.from(since))
                .query(Boolean.class).single());
    }
}
