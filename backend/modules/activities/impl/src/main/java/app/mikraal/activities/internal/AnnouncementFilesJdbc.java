package app.mikraal.activities.internal;

import app.mikraal.activities.api.Announcements;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.files.UploadedFiles;
import app.mikraal.platform.outbox.GroupSource;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Package 11. The attachments of the announcements: the same checks as a family's document ({@link UploadedFiles}),
 * encrypted with a key of the group. Who may see them is decided by {@link AnnouncementsJdbc}. Storage paths use only
 * the id, never the original name.
 */
class AnnouncementFilesJdbc {

    private static final Logger LOG = LoggerFactory.getLogger(AnnouncementFilesJdbc.class);
    private static final int PURGE_BATCH = 500;

    /** @param announcement null while no announcement has it */
    record Row(UUID id, UUID account, UUID announcement, String status, String declaredMime, String name, String mimeType) {
    }

    private final ModuleDb db;
    private final FileStore store;
    private final FieldEncryption encryption;
    private final GroupSource groups;
    private final Clock clock;

    AnnouncementFilesJdbc(ModuleDb db, FileStore store, FieldEncryption encryption, GroupSource groups, Clock clock) {
        this.db = db;
        this.store = store;
        this.encryption = encryption;
        this.groups = groups;
        this.clock = clock;
    }

    private Timestamp now() {
        return Timestamp.from(clock.instant());
    }

    static BusinessError notAvailable() {
        return new BusinessError("file-not-available", 409);
    }

    /** With the permission already checked. Idempotent by id. */
    Announcements.Upload start(UUID account, UUID id, String mimeType, long size, String name) {
        String mime = UploadedFiles.declared(mimeType, size);
        return db.tx().inGroup(() -> {
            int created = db.jdbc().sql("""
                    insert into announcement_file (id, tenant_id, account_id, status, declared_mime, declared_size, name, created_at)
                    values (?, ?, ?, 'pending', ?, ?, ?, ?) on conflict (id) do nothing""")
                    .params(id, CurrentContext.tenantRequired(), account, mime, size, UploadedFiles.cleanName(name), now()).update();
            if (created == 0) {
                // Also when it is of another group: then there is no row to see.
                row(id).filter(f -> "pending".equals(f.status()) && f.account().equals(account) && f.declaredMime().equals(mime))
                        .orElseThrow(AnnouncementFilesJdbc::notAvailable);
            }
            return new Announcements.Upload(id, store.uploadUrl(uploadKey(id), mime, UploadedFiles.UPLOAD_VALIDITY),
                    Map.of("Content-Type", mime), clock.instant().plus(UploadedFiles.UPLOAD_VALIDITY));
        });
    }

    /**
     * Checks and stores what was uploaded, each file in its own transaction, before the announcement that names them is
     * saved. Idempotent. Until then nobody can see it.
     */
    void check(List<UUID> ids, UUID announcement) {
        for (UUID id : ids) {
            // The error comes out of the transaction instead of cutting it: a rejected file stays rejected.
            Optional<BusinessError> rejected = db.tx().inGroup(() -> {
                db.jdbc().sql("select id from announcement_file where id = ? for update").param(id).query(UUID.class).optional();
                return "pending".equals(usable(id, announcement).status()) ? process(id) : Optional.empty();
            });
            if (rejected.isPresent()) {
                throw rejected.get();
            }
        }
    }

    private Row usable(UUID id, UUID announcement) {
        return row(id).filter(f -> List.of("pending", "stored").contains(f.status())
                && (f.announcement() == null || f.announcement().equals(announcement))).orElseThrow(AnnouncementFilesJdbc::notAvailable);
    }

    /** What does not pass is deleted at once and not accepted again: the web uploads it with a new id. */
    private Optional<BusinessError> process(UUID id) {
        if (!store.exists(uploadKey(id))) {
            throw new BusinessError("file-not-uploaded", 409);
        }
        UploadedFiles.Clean clean;
        try {
            clean = UploadedFiles.check(store.read(uploadKey(id)));
        } catch (BusinessError e) {
            store.delete(uploadKey(id));
            db.jdbc().sql("update announcement_file set status = 'rejected' where id = ?").param(id).update();
            return Optional.of(e);
        }
        store.save(storedKey(id), encryption.encryptBytes(CurrentContext.tenantRequired(), clean.content(), location(id)),
                "application/octet-stream");
        store.delete(uploadKey(id));
        db.jdbc().sql("update announcement_file set status = 'stored', mime_type = ?, size = ?, stored_at = ? where id = ?")
                .params(clean.mimeType(), clean.content().length, now(), id).update();
        return Optional.empty();
    }

    /** Inside the announcement's transaction: exactly those, in that order. One taken out is deleted by the purge. */
    void attach(List<UUID> ids, UUID announcement) {
        db.jdbc().sql("update announcement_file set announcement_id = null, position = null where announcement_id = ?")
                .param(announcement).update();
        for (int i = 0; i < ids.size(); i++) {
            int n = db.jdbc().sql("""
                    update announcement_file set announcement_id = ?, position = ?
                    where id = ? and status = 'stored' and announcement_id is null""")
                    .params(announcement, i, ids.get(i)).update();
            if (n == 0) {
                throw notAvailable();
            }
        }
    }

    Map<UUID, List<Announcements.Attachment>> of(Collection<UUID> announcements) {
        Map<UUID, List<Announcements.Attachment>> r = new HashMap<>();
        db.jdbc().sql("""
                select announcement_id, id, name, mime_type, size from announcement_file
                where announcement_id = any(?) order by announcement_id, position""")
                .param(announcements.toArray(UUID[]::new))
                .query((rs, n) -> r.computeIfAbsent(rs.getObject(1, UUID.class), x -> new ArrayList<>()).add(
                        new Announcements.Attachment(rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4), rs.getLong(5))))
                .list();
        return r;
    }

    Optional<Row> row(UUID id) {
        return db.jdbc().sql("""
                select id, account_id, announcement_id, status, declared_mime, name, mime_type from announcement_file where id = ?""")
                .param(id)
                .query((rs, n) -> new Row(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                        rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7)))
                .optional();
    }

    /** With the permission already checked. */
    Announcements.Opened open(Row f) {
        return new Announcements.Opened(encryption.decryptBytes(store.read(storedKey(f.id())), location(f.id())), f.mimeType(), f.name());
    }

    int purge() {
        int n = 0;
        for (UUID tenant : groups.groupIds()) {
            try {
                n += CurrentContext.with(Context.system(tenant), () -> db.tx().inGroupNew(this::purgeGroup));
            } catch (RuntimeException e) {
                LOG.error("ALERT could not delete the unused attachments of a group: group={} reason={}", tenant,
                        e.getClass().getSimpleName());
            }
        }
        return n;
    }

    private int purgeGroup() {
        List<UUID> ids = db.jdbc().sql("""
                select id from announcement_file where announcement_id is null and status in ('pending', 'stored')
                  and created_at < ? order by created_at limit ? for update skip locked""")
                .params(Timestamp.from(clock.instant().minus(UploadedFiles.UNSENT_RETENTION)), PURGE_BATCH).query(UUID.class).list();
        for (UUID id : ids) {
            store.delete(uploadKey(id));
            store.delete(storedKey(id));
        }
        if (!ids.isEmpty()) {
            db.jdbc().sql("update announcement_file set status = 'deleted', deleted_at = ? where id = any(?)")
                    .params(now(), ids.toArray(UUID[]::new)).update();
        }
        return ids.size();
    }

    static String uploadKey(UUID id) {
        return "announcement-uploads/" + id;
    }

    static String storedKey(UUID id) {
        return "announcements/" + id;
    }

    static FieldEncryption.Location location(UUID id) {
        return new FieldEncryption.Location("announcement_file", "content", id);
    }
}
