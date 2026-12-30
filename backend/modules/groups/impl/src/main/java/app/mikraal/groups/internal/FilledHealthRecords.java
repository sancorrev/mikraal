package app.mikraal.groups.internal;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.encryption.FieldEncryption;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Whether a member has a health record with something in it, approved or waiting for review, that can still be read. It
 * decrypts nothing and says nothing of what is inside. Called within the group's transaction.
 */
final class FilledHealthRecords {

    private final ModuleDb db;
    private final FieldEncryption encryption;

    FilledHealthRecords(ModuleDb db, FieldEncryption encryption) {
        this.db = db;
        this.encryption = encryption;
    }

    boolean has(UUID memberId) {
        return !among(List.of(memberId)).isEmpty();
    }

    /** Those who have one. */
    Set<UUID> among(Collection<UUID> members) {
        UUID[] ids = members.toArray(UUID[]::new);
        Set<UUID> r = new HashSet<>();
        db.jdbc().sql("""
                select member_id, content from health_record_version where member_id = any(?) and valid_to is null
                union all
                select member_id, content from health_change_request where member_id = any(?) and status = 'submitted'""")
                .params(ids, ids).query(rs -> {
                    UUID member = rs.getObject(1, UUID.class);
                    if (!r.contains(member) && encryption.readable(rs.getBytes(2))) {
                        r.add(member);
                    }
                });
        return r;
    }
}
