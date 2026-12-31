package app.mikraal.treasury.internal;

import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.files.FileLinks;
import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.files.UploadedFiles;
import app.mikraal.treasury.api.PaymentFiles;
import app.mikraal.treasury.api.Payments;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Package 13. The files of the proofs: the same checks as any other ({@link UploadedFiles}), encrypted with a key of the group.
 * Only whoever sent it and whoever handles the group's money open it: it can carry the bank details of a person.
 */
class ProofFiles implements PaymentFiles {

    static final String PENDING = "pending";
    static final String SENT = "sent";
    static final String ACCEPTED = "accepted";
    static final String REJECTED = "rejected";
    private static final int PURGE_BATCH = 500;

    private final ModuleDb db;
    private final PaymentData data;
    private final TreasuryAccess access;
    private final FileStore store;
    private final FieldEncryption encryption;
    private final FileLinks links;
    private final Clock clock;

    ProofFiles(ModuleDb db, PaymentData data, TreasuryAccess access, FileStore store, FieldEncryption encryption, FileLinks links, Clock clock) {
        this.db = db;
        this.data = data;
        this.access = access;
        this.store = store;
        this.encryption = encryption;
        this.links = links;
        this.clock = clock;
    }

    private Timestamp now() {
        return Timestamp.from(clock.instant());
    }

    private static BusinessError notAvailable() {
        return new BusinessError("file-not-available", 409);
    }

    /** Inside the transaction, with everything else checked. Idempotent by its id. */
    Payments.Upload start(UUID payment, Set<UUID> alsoPays, UUID account, UUID person, UUID id, String mime, long size, String name) {
        int created = db.jdbc().sql("""
                insert into proof (id, tenant_id, payment_id, account_id, person_id, status, declared_mime, declared_size, name, created_at)
                values (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?) on conflict (id) do nothing""")
                .params(id, CurrentContext.tenantRequired(), payment, account, person, mime, size, UploadedFiles.cleanName(name), now()).update();
        if (created == 0) {
            data.proof(id).filter(f -> PENDING.equals(f.status()) && f.account().equals(account) && f.paymentId().equals(payment)
                    && f.declaredMime().equals(mime) && data.paidWith(id).equals(Stream.concat(Stream.of(payment), alsoPays.stream()).collect(Collectors.toSet())))
                    .orElseThrow(ProofFiles::notAvailable);
        } else {
            alsoPays.forEach(p -> db.jdbc().sql("insert into proof_also_pays (tenant_id, proof_id, payment_id) values (?, ?, ?)")
                    .params(CurrentContext.tenantRequired(), id, p).update());
        }
        return new Payments.Upload(id, store.uploadUrl(uploadKey(id), mime, UploadedFiles.UPLOAD_VALIDITY), Map.of("Content-Type", mime),
                clock.instant().plus(UploadedFiles.UPLOAD_VALIDITY));
    }

    /**
     * Checks and stores what was uploaded, inside the transaction. What does not pass is deleted at once and not accepted again:
     * then it returns the error, to be thrown outside so that it stays refused.
     */
    Optional<BusinessError> send(PaymentData.ProofRow f) {
        if (!PENDING.equals(f.status())) {
            throw notAvailable();
        }
        if (!store.exists(uploadKey(f.id()))) {
            throw new BusinessError("file-not-uploaded", 409);
        }
        UploadedFiles.Clean clean;
        try {
            clean = UploadedFiles.check(store.read(uploadKey(f.id())));
        } catch (BusinessError e) {
            store.delete(uploadKey(f.id()));
            db.jdbc().sql("update proof set status = 'refused' where id = ?").param(f.id()).update();
            return Optional.of(e);
        }
        store.save(storedKey(f.id()), encryption.encryptBytes(CurrentContext.tenantRequired(), clean.content(), location(f.id())),
                "application/octet-stream");
        store.delete(uploadKey(f.id()));
        db.jdbc().sql("update proof set status = 'sent', mime_type = ?, size = ?, sent_at = ? where id = ?")
                .params(clean.mimeType(), clean.content().length, now(), f.id()).update();
        return Optional.empty();
    }

    /** With the permission already checked. */
    Payments.Link link(UUID proof, UUID account) {
        FileLinks.Claims c = links.issue(proof, CurrentContext.tenantRequired(), account, UploadedFiles.LINK_VALIDITY);
        return new Payments.Link(links.token(c), c.expiresAt());
    }

    @Override
    public Optional<Payments.File> open(String token) {
        return links.verify(token).flatMap(c -> CurrentContext.with(Context.ofAccount(c.accountId(), c.tenantId()), () -> {
            Optional<PaymentData.ProofRow> found = db.tx().readOnly(() -> data.proof(c.fileId()));
            if (found.isEmpty()) {
                return Optional.empty();
            }
            PaymentData.ProofRow f = found.get();
            if (f.sentAt() == null || !(mine(f, c.accountId()) || access.manages(c.accountId()))) {
                throw new BusinessError("link-expired", 403);
            }
            return Optional.of(new Payments.File(encryption.decryptBytes(store.read(storedKey(f.id())), location(f.id())), f.mimeType(), f.name()));
        }));
    }

    /** Whoever sent it, while they can still pay for that member. */
    private boolean mine(PaymentData.ProofRow f, UUID account) {
        return f.account().equals(account) && db.tx().readOnly(() -> data.find(f.paymentId()))
                .map(p -> access.payer().members().containsKey(p.memberId())).orElse(false);
    }

    /** The uploads nobody sent, a day later, inside the group's transaction. */
    int purge() {
        List<UUID> ids = db.jdbc().sql("""
                select id from proof where status = 'pending' and created_at < ? order by created_at limit ? for update skip locked""")
                .params(Timestamp.from(clock.instant().minus(UploadedFiles.UNSENT_RETENTION)), PURGE_BATCH).query(UUID.class).list();
        ids.forEach(id -> store.delete(uploadKey(id)));
        if (!ids.isEmpty()) {
            db.jdbc().sql("update proof set status = 'deleted', deleted_at = ? where id = any(?)").params(now(), ids.toArray(UUID[]::new)).update();
        }
        return ids.size();
    }

    static String uploadKey(UUID id) {
        return "proof-uploads/" + id;
    }

    static String storedKey(UUID id) {
        return "proofs/" + id;
    }

    static FieldEncryption.Location location(UUID id) {
        return new FieldEncryption.Location("proof", "content", id);
    }
}
