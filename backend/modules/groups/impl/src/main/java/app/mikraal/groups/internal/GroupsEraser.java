package app.mikraal.groups.internal;

import java.sql.Timestamp;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.outbox.GroupSource;
import app.mikraal.platform.personaldata.PersonalDataEraser;
import app.mikraal.platform.personaldata.Retention;

/**
 * Package 14. What the group holds: the person, their documents, their health record and every request about them. It goes
 * last because it holds the identity. Signatures, sections they were in and the withdrawal stay, naming only an id.
 */
final class GroupsEraser implements PersonalDataEraser {

    private final ModuleDb db;
    private final Reads reads;
    private final FileStore store;
    private final DataExportsJdbc exports;
    private final Permissions permissions;
    private final GroupSource groups;
    private final Retention retention;

    GroupsEraser(ModuleDb db, Reads reads, FileStore store, DataExportsJdbc exports, Permissions permissions, GroupSource groups, Retention retention) {
        this.db = db;
        this.reads = reads;
        this.store = store;
        this.exports = exports;
        this.permissions = permissions;
        this.groups = groups;
        this.retention = retention;
    }

    @Override
    public String module() {
        return "groups";
    }

    @Override
    public boolean last() {
        return true;
    }

    @Override
    public void eraseMember(UUID member, Set<UUID> others) {
        Set<UUID> all = new HashSet<>(others);
        all.add(member);
        UUID[] people = all.toArray(UUID[]::new);
        db.tx().inGroup(() -> db.jdbc().sql("select id from enrollment_application where member_id = ?").param(member).query(UUID.class).list())
                .forEach(a -> permissions.forget(FgaObject.application(a)));
        db.tx().inGroupNew(() -> {
            erasing();
            if (retention.erases(Retention.Category.DOCUMENTS)) {
                db.jdbc().sql("select id from document_file where member_id = ?").param(member).query(UUID.class).list().forEach(f -> {
                    store.delete(DocumentFilesJdbc.uploadKey(f));
                    store.delete(DocumentFilesJdbc.storedKey(f));
                });
                of(member, "document_version", "document_file", "document_request", "change_request");
            }
            if (retention.erases(Retention.Category.HEALTH)) {
                of(member, "health_record_version", "health_change_request");
            }
            of(member, "member_data_change_request", "renewal", "round_stay", "update_confirmation");
            db.jdbc().sql("delete from application_inbox where application_id in (select id from enrollment_application where member_id = ?)")
                    .param(member).update();
            of(member, "enrollment_application");
            db.jdbc().sql("delete from guardian_rights where guardianship_id in (select id from guardianship where member_id = ? or guardian_id = any(?))")
                    .params(member, people).update();
            db.jdbc().sql("delete from guardianship where member_id = ? or guardian_id = any(?)").params(member, people).update();
            db.jdbc().sql("delete from invitation_inbox where invitation_id in (select id from invitation where person_id = any(?))").param(people).update();
            for (String table : List.of("invitation", "holdership", "coming_of_age")) {
                db.jdbc().sql("delete from " + table + " where person_id = any(?)").param(people).update();
            }
            // What the group answered to an earlier request may name them.
            db.jdbc().sql("update rights_request set reason = '-' where member_id = ? and reason is not null").param(member).update();
            exports.eraseOf(member);
            anonymize(people);
        });
    }

    @Override
    public void eraseAccountInGroup(UUID account, Set<UUID> people) {
        db.tx().inGroupNew(() -> {
            Timestamp now = reads.now();
            exports.eraseOfAccount(account);
            db.jdbc().sql("update holdership set valid_to = greatest(cast(? as timestamptz), valid_from + interval '1 microsecond') where account_id = ? and valid_to is null")
                    .params(now, account).update();
            db.jdbc().sql("delete from invitation_inbox where invitation_id in (select id from invitation where account_id = ?)").param(account).update();
            db.jdbc().sql("delete from invitation where account_id = ?").param(account).update();
            db.jdbc().sql("delete from application_inbox where account_id = ?").param(account).update();
            // What was never decided concerns nobody any more; a decided one stays with the group, without the email.
            db.jdbc().sql("delete from enrollment_application where account_id = ? and status in ('draft', 'withdrawn')").param(account).update();
            db.jdbc().sql("""
                    update enrollment_application set status = 'withdrawn', decided_at = ?, decided_by = ?, version = version + 1, updated_at = ?
                    where account_id = ? and status in ('submitted', 'waitlisted')""").params(now, account, now, account).update();
            db.jdbc().sql("update enrollment_application set applicant_email = '' where account_id = ?").param(account).update();
            db.jdbc().sql("delete from link_request where account_id = ?").param(account).update();
            db.jdbc().sql("delete from account_block where account_id = ?").param(account).update();
            anonymize(db.jdbc().sql("""
                    select p.id from person p where p.id = any(?) and p.deleted_at is null
                      and not exists (select 1 from membership m where m.person_id = p.id)
                      and not exists (select 1 from position x where x.person_id = p.id)
                      and not exists (select 1 from guardianship g join person c on c.id = g.member_id and c.deleted_at is null where g.guardian_id = p.id)""")
                    .param(people.toArray(UUID[]::new)).query(UUID.class).list().toArray(UUID[]::new));
        });
    }

    @Override
    public void eraseAccount(UUID account) {
        db.tx().withoutGroupNew(() -> db.jdbc().sql("delete from link_request_inbox where account_id = ?").param(account).update());
    }

    @Override
    public Set<UUID> groupsOf(UUID account) {
        Set<UUID> r = new HashSet<>(db.tx().withoutGroupNew(() -> db.jdbc().sql("select distinct tenant_id from application_inbox where account_id = ?")
                .param(account).query(UUID.class).list()));
        // The inbox of requests to be linked does not say the group: only then, each one is asked.
        if (db.tx().withoutGroupNew(() -> db.jdbc().sql("select exists (select 1 from link_request_inbox where account_id = ?)").param(account)
                .query(Boolean.class).single())) {
            for (UUID tenant : groups.groupIds()) {
                if (CurrentContext.with(Context.system(tenant), () -> db.tx().inGroupNew(() -> db.jdbc()
                        .sql("select exists (select 1 from link_request where account_id = ?)").param(account).query(Boolean.class).single()))) {
                    r.add(tenant);
                }
            }
        }
        return r;
    }

    private void erasing() {
        db.jdbc().sql("select set_config('app.erasing', 'on', true)").query(String.class).single();
    }

    private void of(UUID member, String... tables) {
        for (String t : tables) {
            db.jdbc().sql("delete from " + t + " where member_id = ?").param(member).update();
        }
    }

    private void anonymize(UUID[] people) {
        Timestamp now = reads.now();
        db.jdbc().sql("""
                update person set name = '', surnames = '', birth_date = null, address_line = null, postal_code = null, municipality = null,
                  province = null, phone = null, school = null, deleted_at = coalesce(deleted_at, ?), updated_at = ?, version = version + 1
                where id = any(?)""").params(now, now, people).update();
    }
}
