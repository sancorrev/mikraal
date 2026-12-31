package app.mikraal.access.internal;

import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.personaldata.PersonalDataEraser;

/** Package 14. Nobody can act on a deleted person any more, and no account is linked to them or to whoever came with them. */
final class AccessEraser implements PersonalDataEraser {

    private final ModuleDb db;
    private final Permissions permissions;

    AccessEraser(ModuleDb db, Permissions permissions) {
        this.db = db;
        this.permissions = permissions;
    }

    @Override
    public String module() {
        return "access";
    }

    @Override
    public void eraseMember(UUID memberId, Set<UUID> others) {
        permissions.forget(FgaObject.member(memberId));
        Set<UUID> all = new HashSet<>(others);
        all.add(memberId);
        db.tx().inGroupNew(() -> db.jdbc().sql("delete from account_person where tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid and person_id = any(?)")
                .param(all.toArray(UUID[]::new)).update());
    }

    @Override
    public void eraseAccountInGroup(UUID accountId, Set<UUID> people) {
        // The links go in the first step of all: see AccountDeletionJdbc.
    }
}
