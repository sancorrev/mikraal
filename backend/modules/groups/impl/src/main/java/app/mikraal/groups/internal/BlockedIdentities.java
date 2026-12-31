package app.mikraal.groups.internal;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.personaldata.Retention;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 14. Who a deleted person was, encrypted, as long as something that names them by id is kept: without it a
 * signature proves nothing. Nothing in the product reads it.
 */
final class BlockedIdentities {

    private final ModuleDb db;
    private final Reads reads;
    private final FieldEncryption encryption;
    private final Retention retention;
    private final JsonMapper json;

    BlockedIdentities(ModuleDb db, Reads reads, FieldEncryption encryption, Retention retention, JsonMapper json) {
        this.db = db;
        this.reads = reads;
        this.encryption = encryption;
        this.retention = retention;
        this.json = json;
    }

    /** Guardians who are in the group only because of that member: no other child in it, no record of their own and no position. */
    Set<UUID> onlyBecauseOf(UUID member) {
        return new HashSet<>(db.jdbc().sql("""
                select distinct g.guardian_id from guardianship g join person p on p.id = g.guardian_id and p.deleted_at is null
                where g.member_id = ? and not exists (
                    select 1 from guardianship o join person c on c.id = o.member_id and c.deleted_at is null
                    where o.guardian_id = g.guardian_id and o.member_id <> g.member_id)
                  and not exists (select 1 from membership m where m.person_id = g.guardian_id)
                  and not exists (select 1 from position x where x.person_id = g.guardian_id)""").param(member).query(UUID.class).list());
    }

    void block(UUID member, Set<UUID> others, LocalDate lastDay) {
        UUID tenant = CurrentContext.tenantRequired();
        LocalDate last = lastDay == null ? reads.today() : lastDay;
        LocalDate roundEnd = db.jdbc().sql("select valid_to from round where valid_from <= ? and valid_to >= ? order by valid_to desc limit 1")
                .params(last, last).query(LocalDate.class).optional().orElse(null);
        LocalDate until = retention.identityUntil(last, roundEnd);
        Set<UUID> all = new HashSet<>(others);
        all.add(member);
        for (UUID id : all) {
            reads.person(id).ifPresent(p -> {
                Map<String, String> who = new LinkedHashMap<>();
                who.put("name", p.name());
                who.put("surnames", p.surnames());
                if (p.birthDate() != null) {
                    who.put("birthDate", p.birthDate().toString());
                }
                byte[] sealed = encryption.encrypt(tenant, json.writeValueAsString(who), new FieldEncryption.Location("blocked_identity", "content", id));
                db.jdbc().sql("""
                        insert into blocked_identity (tenant_id, person_id, content, keep_until, created_at) values (?, ?, ?, ?, ?)
                        on conflict do nothing""").params(tenant, id, sealed, until, Timestamp.from(reads.now().toInstant())).update();
            });
        }
    }

    int purge() {
        return db.jdbc().sql("delete from blocked_identity where keep_until < ?").params(List.of(reads.today())).update();
    }
}
