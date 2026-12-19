package app.mikraal.groups.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.Timestamp;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Package 03. Changing a guardian's rights: closes the current row and opens another (history with who, when,
 * before, after and reason), publishes {@code groups.guardian-rights-changed.v1} and, once committed, waits until the
 * permissions are exactly like that.
 */
class GuardianRights {

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final Accounts accounts;
    private final Permissions permissions;
    private final ApplyNow apply;

    GuardianRights(ModuleDb db, Outbox outbox, Reads reads, Accounts accounts, Permissions permissions, ApplyNow apply) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.accounts = accounts;
        this.permissions = permissions;
        this.apply = apply;
    }

    /** Inside the caller's transaction. Returns false if there was nothing to change. */
    boolean change(Reads.CurrentGuardian guardian, UUID member, Set<String> rights, String origin, String reason, UUID actor) {
        // Locks the guardianship: two simultaneous changes on the same guardian run one after the other.
        db.jdbc().sql("select id from guardianship where id = ? for update").param(guardian.guardianshipId()).query(UUID.class).single();
        Timestamp now = reads.now();
        db.jdbc().sql("update guardian_rights set valid_to = ? where guardianship_id = ? and valid_to is null")
                .params(now, guardian.guardianshipId()).update();
        db.jdbc().sql("""
                insert into guardian_rights (id, tenant_id, guardianship_id, rights, origin, reason, actor_account_id, valid_from)
                values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?, ?)""")
                .params(Ids.newId(), guardian.guardianshipId(), rights.toArray(String[]::new), origin, reason, actor, now)
                .update();
        db.jdbc().sql("update person set version = version + 1, updated_at = ? where id = ?").params(now, member).update();
        outbox.publish(Event.of("groups.guardian-rights-changed.v1", Map.of(
                "guardianPersonId", guardian.guardianId(), "memberId", member, "rights", Reads.list(rights), "origin", origin)));
        return true;
    }

    /** Outside the transaction, already committed: the guardian's permissions end up exactly as their rights. */
    void awaitApplied(UUID guardianPerson, UUID member, Set<String> rights) {
        UUID account = accounts.accountsOfPeople(List.of(guardianPerson)).get(guardianPerson);
        if (account == null) {
            return; // Without an account there are no permissions to remove.
        }
        FgaObject object = FgaObject.member(member);
        apply.to(() -> Relations.OF_RIGHT.entrySet().stream()
                .allMatch(e -> permissions.can(account, e.getValue(), object) == rights.contains(e.getKey())));
    }

    /** Dispatches pending events right away (for example, the permissions of a newly registered member). */
    void dispatch() {
        apply.dispatch();
    }

    /** Dispatches pending events until the condition holds (or 503 permissions-unavailable). */
    void to(java.util.function.BooleanSupplier applied) {
        apply.to(applied);
    }
}
