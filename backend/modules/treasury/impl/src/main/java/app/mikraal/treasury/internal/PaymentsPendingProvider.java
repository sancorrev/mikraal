package app.mikraal.treasury.internal;

import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.pending.PendingProvider;
import app.mikraal.treasury.api.Payments;
import java.time.LocalDate;
import java.util.List;

/**
 * Package 13. For the family home (package 09), what there is to pay and what the treasury has not looked at yet. Only to
 * whoever can pay for that member, and never the amount.
 */
class PaymentsPendingProvider implements PendingProvider {

    private static final String SCREEN = "payment";

    private final ModuleDb db;
    private final PaymentData data;
    private final TreasuryAccess access;

    PaymentsPendingProvider(ModuleDb db, PaymentData data, TreasuryAccess access) {
        this.db = db;
        this.data = data;
        this.access = access;
    }

    @Override
    public String key() {
        return "payments";
    }

    /** With nothing to pay in the group, a single query and no question to the permissions. */
    @Override
    public Snapshot snapshot() {
        if (CurrentContext.tenantId().isEmpty() || !db.tx().readOnly(() -> db.jdbc()
                .sql("select exists (select 1 from payment where status in ('pending', 'rejected', 'in-review'))").query(Boolean.class).single())) {
            return Snapshot.empty();
        }
        TreasuryAccess.Payer me = access.payer();
        if (me.members().isEmpty()) {
            return Snapshot.empty();
        }
        LocalDate today = access.today();
        List<PaymentData.Row> rows = db.tx().readOnly(() -> data.ofMembers(me.members().keySet()));
        return new Snapshot(rows.stream().filter(PaymentData.Row::toPay).map(r -> new Pending(
                        Payments.REJECTED.equals(r.status()) ? "payment-rejected" : "payment-to-send", member(r, me), reference(r), r.dueDate(),
                        r.overdue(today), true, r.createdAt(), PAY, new Target(SCREEN, r.id()))).toList(),
                rows.stream().filter(r -> Payments.IN_REVIEW.equals(r.status()) && r.leads()).map(r -> new InReview("payment-in-review", member(r, me),
                        reference(r), r.sentAt(), PAY, new Target(SCREEN, r.id()))).toList());
    }

    private static Member member(PaymentData.Row r, TreasuryAccess.Payer me) {
        NoticeAudiences.Mine m = me.members().get(r.memberId());
        return new Member(m.id(), m.name(), m.isMe());
    }

    private static Reference reference(PaymentData.Row r) {
        return new Reference(r.id(), r.title());
    }
}
