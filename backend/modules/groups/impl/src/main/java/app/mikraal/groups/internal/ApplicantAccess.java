package app.mikraal.groups.internal;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Package 04. The only exception to "the group comes from the session": an applicant does not belong to the group yet. Here,
 * and only here, it is decided which group an account works in when it is not its own:
 * <ul>
 *   <li>to apply or to say you are already in: the group of the (searchable) public profile or of a current
 *   link, always verified;</li>
 *   <li>for an existing application: the group stored for that account in the {@code application_inbox} index.</li>
 * </ul>
 * Inside, RLS shows only that group and the queries also filter by account. Tested by
 * {@code EnrollmentTest}.
 */
class ApplicantAccess {

    private final ModuleDb db;

    ApplicantAccess(ModuleDb db) {
        this.db = db;
    }

    /** Group one can apply to: verified and either searchable or with that current link. 404 otherwise. */
    UUID groupToApply(UUID groupId, String linkCode) {
        if (groupId == null) {
            throw Reads.notFound();
        }
        boolean ok = db.tx().withoutGroup(() -> db.jdbc().sql("""
                select count(*) from public_profile f
                where f.group_id = ? and f.verified
                  and (f.searchable or exists (select 1 from group_link e
                       where e.group_id = f.group_id and e.code = ? and e.revoked_at is null))""")
                .params(groupId, linkCode == null ? "" : linkCode).query(Integer.class).single() > 0);
        if (!ok) {
            throw Reads.notFound();
        }
        return groupId;
    }

    /** Group of an application of this account. Another account's, or a missing one, gives 404. */
    UUID groupOfApplication(UUID account, UUID applicationId) {
        return db.tx().withoutGroup(() -> db.jdbc().sql("select tenant_id from application_inbox where application_id = ? and account_id = ?")
                .params(applicationId, account).query(UUID.class).optional()).orElseThrow(Reads::notFound);
    }

    /** New transaction in that group, with the account as "applicant" actor. */
    <T> T inGroup(UUID account, UUID tenant, Supplier<T> action) {
        return CurrentContext.with(Context.ofAccount(account, tenant).onBehalfOf("applicant"), () -> db.tx().inGroupNew(action));
    }
}
