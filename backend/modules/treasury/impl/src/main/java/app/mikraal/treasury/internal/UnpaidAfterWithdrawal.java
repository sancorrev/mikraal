package app.mikraal.treasury.internal;

import java.time.LocalDate;
import java.util.UUID;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.personaldata.WithdrawalEffect;

/** Package 14. The payments a member would no longer owe: what {@link MemberFees} closes when it takes effect. */
final class UnpaidAfterWithdrawal implements WithdrawalEffect {

    private final ModuleDb db;
    private final PaymentData data;

    UnpaidAfterWithdrawal(ModuleDb db, PaymentData data) {
        this.db = db;
        this.data = data;
    }

    @Override
    public String key() {
        return PAYMENTS;
    }

    @Override
    public int count(UUID memberId, LocalDate lastDay) {
        return db.tx().inGroup(() -> data.unpaidOf(memberId).size());
    }
}
