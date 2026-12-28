package app.mikraal.groups.internal;

import app.mikraal.groups.api.DocumentFiles;
import app.mikraal.groups.api.Documents;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.files.FileLinks;
import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.files.UploadedFiles;
import app.mikraal.platform.outbox.GroupSource;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Package 05. Uploaded files: the signed upload URL, the check of the real type and size, removing what photos carry
 * inside, encryption with the group and round key, short-lived links to open them and deleting the uploads that are
 * never sent. Storage paths use only the id: never the original name.
 */
class DocumentFilesJdbc implements DocumentFiles, AutoCloseable {

    private static final Logger LOG = LoggerFactory.getLogger(DocumentFilesJdbc.class);

    record FileRow(UUID id, UUID accountId, UUID memberId, UUID typeId, UUID roundId, String status, String declaredMime,
                   long declaredSize, String mimeType, String name, UUID changeRequestId) {
    }

    private final ModuleDb db;
    private final Reads reads;
    private final DocumentData data;
    private final DocumentAccess access;
    private final FileStore store;
    private final FieldEncryption encryption;
    private final FileLinks links;
    private final Audit audit;
    private final GroupSource groups;
    private final Clock clock;
    private ScheduledExecutorService executor;

    DocumentFilesJdbc(ModuleDb db, Reads reads, DocumentData data, DocumentAccess access, FileStore store,
                      FieldEncryption encryption, FileLinks links, Audit audit, GroupSource groups, Clock clock) {
        this.db = db;
        this.reads = reads;
        this.data = data;
        this.access = access;
        this.store = store;
        this.encryption = encryption;
        this.links = links;
        this.audit = audit;
        this.groups = groups;
        this.clock = clock;
    }

    // --- upload ---

    /** Inside the transaction, with the family's access already checked. Idempotent by id. */
    Documents.Upload startUpload(UUID account, Documents.NewUpload u, DocumentData.Membership m) {
        String mime = UploadedFiles.declared(u.mimeType(), u.size());
        reads.block(u.id());
        Optional<FileRow> existing = file(u.id());
        if (existing.isPresent()) {
            FileRow f = existing.get();
            if (!"pending".equals(f.status()) || !f.accountId().equals(account) || !f.memberId().equals(u.memberId())
                    || !f.typeId().equals(u.documentTypeId()) || !f.declaredMime().equals(mime)) {
                throw new BusinessError("file-not-available", 409);
            }
        } else {
            db.jdbc().sql("""
                    insert into document_file (id, tenant_id, account_id, member_id, document_type_id, round_id, status,
                      declared_mime, declared_size, name, created_at)
                    values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)""")
                    .params(u.id(), account, u.memberId(), u.documentTypeId(), m.roundId(), mime, u.size(), UploadedFiles.cleanName(u.name()),
                            reads.now())
                    .update();
        }
        return new Documents.Upload(u.id(), store.uploadUrl(uploadKey(u.id()), mime, UploadedFiles.UPLOAD_VALIDITY),
                Map.of("Content-Type", mime), clock.instant().plus(UploadedFiles.UPLOAD_VALIDITY));
    }

    /**
     * Checks and stores the uploaded files a change request names, each in its own transaction, before the request
     * is saved. Idempotent: a file already stored is left as it is. Until then nobody can see it.
     */
    void check(List<UUID> ids, UUID member, UUID type, UUID requestId) {
        for (UUID id : ids) {
            db.tx().inGroup(() -> {
                reads.block(id);
                FileRow f = file(id).orElseThrow(() -> new BusinessError("file-not-available", 409));
                if (!f.memberId().equals(member) || !f.typeId().equals(type)
                        || (f.changeRequestId() != null && !f.changeRequestId().equals(requestId))) {
                    throw new BusinessError("file-not-available", 409);
                }
                switch (f.status()) {
                    case "stored" -> {
                        return null;
                    }
                    case "pending" -> {
                        process(f);
                        return null;
                    }
                    default -> throw new BusinessError("file-not-available", 409);
                }
            });
        }
    }

    private void process(FileRow f) {
        if (!store.exists(uploadKey(f.id()))) {
            throw new BusinessError("file-not-uploaded", 409);
        }
        UploadedFiles.Clean clean;
        try {
            clean = UploadedFiles.check(store.read(uploadKey(f.id())));
        } catch (BusinessError e) {
            reject(f);
            throw e;
        }
        byte[] sealed = encryption.encryptBytes(f.roundId(), clean.content(), location(f.id()));
        store.save(storedKey(f.id()), sealed, "application/octet-stream");
        store.delete(uploadKey(f.id()));
        db.jdbc().sql("""
                update document_file set status = 'stored', mime_type = ?, size = ?, stored_at = ? where id = ?""")
                .params(clean.mimeType(), clean.content().length, reads.now(), f.id()).update();
    }

    /** A rejected file is deleted at once and is not accepted again: the app uploads it with a new id. */
    private void reject(FileRow f) {
        store.delete(uploadKey(f.id()));
        // In its own transaction: it stays rejected even though the request fails.
        db.tx().inGroupNew(() -> db.jdbc().sql("update document_file set status = 'rejected' where id = ?")
                .param(f.id()).update());
    }

    void attach(List<UUID> ids, UUID requestId) {
        db.jdbc().sql("update document_file set change_request_id = ? where id = any(?) and change_request_id is null")
                .params(requestId, ids.toArray(UUID[]::new)).update();
    }

    /** Inside the transaction: the files of the request, all stored, of this member and type, and free. */
    void requireUsable(List<UUID> ids, UUID member, UUID type, UUID requestId) {
        for (UUID id : ids) {
            FileRow f = file(id).orElseThrow(() -> new BusinessError("file-not-available", 409));
            if (!"stored".equals(f.status()) || !f.memberId().equals(member) || !f.typeId().equals(type)
                    || (f.changeRequestId() != null && !f.changeRequestId().equals(requestId))) {
                throw new BusinessError("file-not-available", 409);
            }
        }
    }

    // --- links and opening ---

    /** Visible file (stored and named by a change request) with the category of its request. */
    Optional<Map.Entry<FileRow, DocumentData.RequestRow>> visible(UUID fileId) {
        return file(fileId).filter(f -> "stored".equals(f.status()) && f.changeRequestId() != null)
                .flatMap(f -> data.request(f.changeRequestId()).map(r -> Map.entry(f, r)));
    }

    /** The access was checked by the caller. Opening a medical document is audited. */
    Documents.Link issue(UUID account, FileRow f, DocumentData.RequestRow r) {
        if (DocumentAccess.MEDICAL.equals(r.category())) {
            audit.register("document.medical", "read", f.memberId(), "file-link");
        }
        FileLinks.Claims c = links.issue(f.id(), CurrentContext.tenantRequired(), account, UploadedFiles.LINK_VALIDITY);
        return new Documents.Link(links.token(c), c.expiresAt());
    }

    @Override
    public Opened open(String token) {
        FileLinks.Claims c = links.verify(token).orElseThrow(DocumentFilesJdbc::expired);
        return CurrentContext.with(Context.ofAccount(c.accountId(), c.tenantId()), () -> {
            java.util.Set<UUID> me = access.myPeople();
            return db.tx().inGroup(() -> {
                var e = visible(c.fileId()).orElseThrow(DocumentFilesJdbc::expired);
                FileRow f = e.getKey();
                DocumentData.RequestRow r = e.getValue();
                // The permission is checked again: a right withdrawn in the meantime closes the link.
                boolean kraal = access.canReview(c.accountId(), f.memberId(), r.reviewer(), r.category());
                boolean family = !kraal && access.familyPerson(c.accountId(), me, f.memberId()).isPresent()
                        && access.familyCanOpen(c.accountId(), f.memberId(), r.category());
                if (!kraal && !family) {
                    throw expired();
                }
                byte[] content = encryption.decryptBytes(store.read(storedKey(f.id())), location(f.id()));
                return new Opened(content, f.mimeType(), f.name());
            });
        });
    }

    // --- unsent uploads ---

    synchronized void start(Duration interval) {
        executor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "unsent-uploads");
            t.setDaemon(true);
            return t;
        });
        executor.scheduleWithFixedDelay(() -> {
            try {
                purgeUnsent();
            } catch (RuntimeException e) {
                LOG.error("ALERT could not delete unsent uploads: {}", e.getClass().getSimpleName());
            }
        }, interval.toMillis(), interval.toMillis(), TimeUnit.MILLISECONDS);
    }

    @Override
    public int purgeUnsent() {
        int n = 0;
        for (UUID tenant : groups.groupIds()) {
            n += CurrentContext.with(Context.system(tenant), () -> db.tx().inGroupNew(this::purgeGroup));
        }
        return n;
    }

    private int purgeGroup() {
        Timestamp limit = Timestamp.from(clock.instant().minus(UploadedFiles.UNSENT_RETENTION));
        List<UUID> ids = db.jdbc().sql("""
                select id from document_file where change_request_id is null and status in ('pending', 'stored', 'rejected')
                  and created_at < ? for update skip locked""")
                .param(limit).query(UUID.class).list();
        List<UUID> done = new ArrayList<>();
        for (UUID id : ids) {
            store.delete(uploadKey(id));
            store.delete(storedKey(id));
            done.add(id);
        }
        if (!done.isEmpty()) {
            db.jdbc().sql("update document_file set status = 'deleted', deleted_at = ? where id = any(?)")
                    .params(reads.now(), done.toArray(UUID[]::new)).update();
        }
        return done.size();
    }

    @Override
    public synchronized void close() {
        if (executor != null) {
            executor.shutdownNow();
        }
    }

    // --- helpers ---

    Optional<FileRow> file(UUID id) {
        return db.jdbc().sql("""
                select id, account_id, member_id, document_type_id, round_id, status, declared_mime, declared_size, mime_type,
                       name, change_request_id from document_file where id = ?""")
                .param(id)
                .query((rs, n) -> new FileRow(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                        rs.getObject(4, UUID.class), rs.getObject(5, UUID.class), rs.getString(6), rs.getString(7), rs.getLong(8),
                        rs.getString(9), rs.getString(10), rs.getObject(11, UUID.class)))
                .optional();
    }

    static String uploadKey(UUID id) {
        return "uploads/" + id;
    }

    static String storedKey(UUID id) {
        return "documents/" + id;
    }

    private static FieldEncryption.Location location(UUID id) {
        return new FieldEncryption.Location("document_file", "content", id);
    }

    static BusinessError expired() {
        return new BusinessError("link-expired", 403);
    }
}
