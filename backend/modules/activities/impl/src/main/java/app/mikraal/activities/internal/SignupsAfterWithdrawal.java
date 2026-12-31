package app.mikraal.activities.internal;

import java.time.LocalDate;
import java.util.UUID;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.personaldata.WithdrawalEffect;

/** Package 14. The activities a member would no longer go to: what {@link WithdrawnMembers} cancels when it takes effect. */
final class SignupsAfterWithdrawal implements WithdrawalEffect {

    private final ModuleDb db;

    SignupsAfterWithdrawal(ModuleDb db) {
        this.db = db;
    }

    @Override
    public String key() {
        return SIGNUPS;
    }

    @Override
    public int count(UUID memberId, LocalDate lastDay) {
        return db.tx().readOnly(() -> db.jdbc().sql("""
                select count(distinct a.id) from activity_signup s join activity a on a.id = s.activity_id
                where s.member_id = ? and s.status <> 'cancelled' and a.status = 'published' and a.start_date > ?""").params(memberId, lastDay)
                .query(Integer.class).single());
    }
}
