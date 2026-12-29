package app.mikraal.groups.internal;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.encryption.FieldEncryption;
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
        return db.jdbc().sql("""
                select content from health_record_version where member_id = ? and valid_to is null
                union all
                select content from health_change_request where member_id = ? and status = 'submitted'""")
                .params(memberId, memberId).query((rs, n) -> rs.getBytes(1)).list().stream().anyMatch(encryption::readable);
    }
}
