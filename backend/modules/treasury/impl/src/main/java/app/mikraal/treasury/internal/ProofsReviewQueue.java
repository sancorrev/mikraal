package app.mikraal.treasury.internal;

import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.pending.ReviewQueueProvider;
import app.mikraal.treasury.api.Payments;
import java.sql.Timestamp;
import java.util.Map;
import java.util.Optional;

/** Package 13. The proofs that wait for the treasury, in the summary of the kraal web (package 09). */
class ProofsReviewQueue implements ReviewQueueProvider {

    private final ModuleDb db;
    private final TreasuryAccess access;

    ProofsReviewQueue(ModuleDb db, TreasuryAccess access) {
        this.db = db;
        this.access = access;
    }

    @Override
    public String key() {
        return "payments";
    }

    @Override
    public int order() {
        return 80;
    }

    @Override
    public Optional<Queue> queue() {
        if (!access.manages(CurrentContext.accountId().orElseThrow())) {
            return Optional.empty();
        }
        return Optional.of(db.tx().readOnly(() -> db.jdbc()
                .sql("select count(*), min(s.sent_at) from payment p join proof s on s.payment_id = p.id and s.status = 'sent'")
                .query((rs, n) -> {
                    Timestamp oldest = rs.getTimestamp(2);
                    return new Queue(rs.getInt(1), oldest == null ? null : oldest.toInstant(), "payments", Map.of("status", Payments.IN_REVIEW));
                }).single()));
    }
}
