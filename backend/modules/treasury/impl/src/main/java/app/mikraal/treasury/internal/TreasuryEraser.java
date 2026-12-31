package app.mikraal.treasury.internal;

import java.util.Set;
import java.util.UUID;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.personaldata.PersonalDataEraser;

/**
 * Package 14. Payments, proofs and receipts are always kept (the retention does not allow anything else): they name the
 * member only by id. Receipts carry the name because that is what a receipt is, and stay encrypted.
 */
final class TreasuryEraser implements PersonalDataEraser {

    private final ModuleDb db;

    TreasuryEraser(ModuleDb db) {
        this.db = db;
    }

    @Override
    public String module() {
        return "treasury";
    }

    @Override
    public void eraseMember(UUID memberId, Set<UUID> others) {
        // Nothing: see above.
    }

    @Override
    public void eraseAccountInGroup(UUID account, Set<UUID> people) {
        db.tx().inGroupNew(() -> {
            db.jdbc().sql("select set_config('app.erasing', 'on', true)").query(String.class).single();
            db.jdbc().sql("delete from group_account_acknowledgement where account_id = ?").param(account).update();
        });
    }
}
