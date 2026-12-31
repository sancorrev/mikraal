package app.mikraal.activities.internal;

import java.util.Set;
import java.util.UUID;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.personaldata.PersonalDataEraser;
import app.mikraal.platform.personaldata.Retention;

/** Package 14. The sign-ups of a member, and what an account received, read and chose. What the group published stays. */
final class ActivitiesEraser implements PersonalDataEraser {

    private final ModuleDb db;
    private final Retention retention;

    ActivitiesEraser(ModuleDb db, Retention retention) {
        this.db = db;
        this.retention = retention;
    }

    @Override
    public String module() {
        return "activities";
    }

    @Override
    public void eraseMember(UUID member, Set<UUID> others) {
        db.tx().inGroupNew(() -> {
            erasing();
            if (retention.erases(Retention.Category.ACTIVITIES)) {
                run("delete from activity_signup_transition where signup_id in (select id from activity_signup where member_id = ?)", member);
                run("delete from activity_signup where member_id = ?", member);
            }
            run("delete from notification_delivery where notification_id in (select id from notification where ? = any(member_ids))", member);
            run("delete from notification where ? = any(member_ids)", member);
            db.jdbc().sql("update notice_recipient set member_ids = array_remove(member_ids, ?) where ? = any(member_ids)").params(member, member).update();
        });
    }

    @Override
    public void eraseAccountInGroup(UUID account, Set<UUID> people) {
        db.tx().inGroupNew(() -> {
            erasing();
            run("delete from notification_delivery where notification_id in (select id from notification where account_id = ?)", account);
            run("delete from notification where account_id = ?", account);
            run("delete from notice_recipient where account_id = ?", account);
            run("delete from announcement_reading where account_id = ?", account);
        });
    }

    @Override
    public void eraseAccount(UUID account) {
        db.tx().withoutGroupNew(() -> {
            run("delete from device_endpoint_owner where account_id = ?", account);
            run("delete from device where account_id = ?", account);
            run("delete from notification_preference where account_id = ?", account);
            run("delete from calendar_link where account_id = ?", account);
            return null;
        });
    }

    private void erasing() {
        db.jdbc().sql("select set_config('app.erasing', 'on', true)").query(String.class).single();
    }

    private void run(String sql, UUID id) {
        db.jdbc().sql(sql).param(id).update();
    }
}
