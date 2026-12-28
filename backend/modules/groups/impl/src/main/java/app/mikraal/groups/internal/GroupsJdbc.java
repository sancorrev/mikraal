package app.mikraal.groups.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.NotLinkedToGroup;
import app.mikraal.groups.api.Groups;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.RequestMemo;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.outbox.GroupSource;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;

/** Reads the group-less table {@code groups.scout_group}. Also the source for the event dispatcher. */
@Component
class GroupsJdbc implements Groups, GroupSource {

    private final ModuleDb db;
    private final Accounts accounts;
    private final Clock clock;

    GroupsJdbc(@Qualifier("groupsDb") ModuleDb db, Accounts accounts, Clock clock) {
        this.db = db;
        this.accounts = accounts;
        this.clock = clock;
    }

    @Override
    public LinkSummary linkSummary(UUID tenantId, UUID personId) {
        UUID account = CurrentContext.accountId().orElseThrow(NotLinkedToGroup::new);
        // access decides the permission: the account-person link is its own.
        if (!accounts.hasLink(tenantId, personId)) {
            throw new NotLinkedToGroup();
        }
        Timestamp now = Timestamp.from(clock.instant());
        return CurrentContext.with(Context.ofAccount(account, tenantId), () -> db.tx().inGroupNew(() -> {
            record Group(String name, String zone) {
            }
            Group g = db.jdbc().sql("select name, time_zone from scout_group where id = ?").param(tenantId)
                    .query((rs, n) -> new Group(rs.getString(1), rs.getString(2))).single();
            LocalDate today = LocalDate.ofInstant(clock.instant(), ZoneId.of(g.zone()));
            boolean guardian = db.jdbc().sql("""
                    select exists (select 1 from guardianship where guardian_id = ? and valid_from <= ? and (valid_to is null or valid_to > ?))""")
                    .params(personId, now, now).query(Boolean.class).single();
            boolean holder = db.jdbc().sql("""
                    select exists (select 1 from membership pe join person p on p.tenant_id = pe.tenant_id and p.id = pe.person_id
                                   where pe.person_id = ? and pe.role = 'member' and pe.valid_from <= ? and (pe.valid_to is null or pe.valid_to > ?)
                                   and p.deleted_at is null and p.birth_date <= ?)""")
                    .params(personId, now, now, java.sql.Date.valueOf(today.minusYears(18))).query(Boolean.class).single();
            boolean position = db.jdbc().sql("""
                    select exists (select 1 from position where person_id = ? and valid_from <= ? and (valid_to is null or valid_to > ?))""")
                    .params(personId, now, now).query(Boolean.class).single();
            return new LinkSummary(tenantId, g.name(), guardian || holder, position);
        }));
    }

    @Override
    public List<UUID> ids() {
        return db.tx().withoutGroup(() -> db.jdbc().sql("select id from scout_group order by id").query(UUID.class).list());
    }

    @Override
    public List<UUID> groupIds() {
        return ids();
    }

    @Override
    public Optional<String> name(UUID groupId) {
        return RequestMemo.of(List.of("groups.name", groupId), () -> db.tx().withoutGroup(() -> db.jdbc()
                .sql("select name from scout_group where id = ?").param(groupId).query(String.class).optional()));
    }

    @Override
    public Optional<ZoneId> timeZone(UUID groupId) {
        return db.tx().withoutGroup(() -> db.jdbc().sql("select time_zone from scout_group where id = ?").param(groupId)
                .query(String.class).optional().map(ZoneId::of));
    }
}
