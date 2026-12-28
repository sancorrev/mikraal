package app.mikraal.access.internal;

import app.mikraal.access.api.Sessions;
import app.mikraal.access.api.NotLinkedToGroup;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.Optional;
import java.util.UUID;

/**
 * Sessions in {@code access.session}, and the active group of each web in {@code access.session_web_group}. Read without a group, with the account set: the policy on
 * {@code app.account_id} only shows that account's.
 */
class SessionsJdbc implements Sessions {

    private final ModuleDb db;
    private final Clock clock;

    SessionsJdbc(ModuleDb db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    @Override
    public ResolvedSession resolve(String idpSubject, String sid, Optional<String> web) {
        Optional<UUID> account = account(idpSubject);
        if (account.isEmpty() || sid == null || sid.isBlank()) {
            return new ResolvedSession(account, Optional.empty());
        }
        record Status(Optional<UUID> tenant, boolean closed) {
        }
        Status status = CurrentContext.with(Context.ofAccount(account.get(), null), () -> db.tx().withoutGroup(() -> {
            Timestamp now = Timestamp.from(clock.instant());
            db.jdbc().sql("""
                          insert into session (sid, account_id, created_at, changed_at) values (?, ?, ?, ?)
                          on conflict (sid) do nothing""")
                    .params(sid, account.get(), now, now).update();
            return db.jdbc().sql("""
                                 select case when cast(:web as text) is null then s.tenant_id else g.tenant_id end,
                                        s.closed_at is not null
                                 from session s left join session_web_group g on g.sid = s.sid and g.web = :web
                                 where s.sid = :sid and s.account_id = :account""")
                    .param("web", web.orElse(null)).param("sid", sid).param("account", account.get())
                    .query((rs, n) -> new Status(Optional.ofNullable(rs.getObject(1, UUID.class)), rs.getBoolean(2)))
                    .optional().orElse(new Status(Optional.empty(), false));
        }));
        if (status.closed()) {
            return new ResolvedSession(account, Optional.empty(), true);
        }
        return new ResolvedSession(account, status.tenant());
    }

    private Optional<UUID> account(String idpSubject) {
        return db.tx().withoutGroup(() -> db.jdbc()
                .sql("select id from account where idp_subject = ? and deleted_at is null")
                .param(idpSubject).query(UUID.class).optional());
    }

    @Override
    public void close(String idpSubject, String sid) {
        account(idpSubject).ifPresent(id -> CurrentContext.with(Context.ofAccount(id, null), () -> db.tx().withoutGroup(() -> db.jdbc()
                .sql("update session set closed_at = ? where sid = ? and account_id = ? and closed_at is null")
                .params(Timestamp.from(clock.instant()), sid, id).update())));
    }

    @Override
    public void setGroup(UUID accountId, String sid, Optional<String> web, UUID tenantId) {
        CurrentContext.with(Context.ofAccount(accountId, null), () -> db.tx().withoutGroup(() -> {
            boolean linked = db.jdbc().sql("""
                                              select exists (select 1 from account_person
                                              where account_id = ? and tenant_id = ? and valid_to is null)""")
                    .params(accountId, tenantId).query(Boolean.class).single();
            if (!linked) {
                throw new NotLinkedToGroup();
            }
            Timestamp now = Timestamp.from(clock.instant());
            int n = web.isEmpty()
                    ? db.jdbc().sql("update session set tenant_id = ?, changed_at = ? where sid = ? and account_id = ? "
                                    + "and closed_at is null")
                            .params(tenantId, now, sid, accountId).update()
                    : db.jdbc().sql("""
                                    insert into session_web_group (sid, web, account_id, tenant_id, changed_at)
                                    select sid, ?, account_id, ?, ? from session
                                    where sid = ? and account_id = ? and closed_at is null
                                    on conflict (sid, web) do update
                                    set tenant_id = excluded.tenant_id, changed_at = excluded.changed_at""")
                            .params(web.get(), tenantId, now, sid, accountId).update();
            if (n == 0) {
                throw new NotLinkedToGroup();
            }
            return null;
        }));
    }
}
