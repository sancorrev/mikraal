package app.mikraal.groups.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.Documents;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

/**
 * Package 05. Documents for the family: what each member has to deliver, uploading pages and delivering them as a
 * change request. The permissions are checked here, not only in the BFF.
 */
class DocumentsJdbc implements Documents {

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final DocumentData data;
    private final DocumentAccess access;
    private final DocumentFilesJdbc files;
    private final SignatureData signatures;
    private final Permissions permissions;

    DocumentsJdbc(ModuleDb db, Outbox outbox, Reads reads, DocumentData data, DocumentAccess access, DocumentFilesJdbc files,
                  SignatureData signatures, Permissions permissions) {
        this.permissions = permissions;
        this.signatures = signatures;
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.data = data;
        this.access = access;
        this.files = files;
    }

    @Override
    public Map<UUID, Count> childrenCounts() {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        Set<UUID> me = access.myPeople();
        Map<UUID, List<DocumentData.Item>> items = db.tx().readOnly(() -> data.items(data.memberships(
                reads.mine(account, me).stream().filter(p -> !p.own()).map(Reads.Mine::id).toList())));
        // Asked together and without holding a connection.
        List<Permissions.Check> checks = items.keySet().stream().flatMap(m -> Stream.of(Relations.CAN_VIEW,
                Relations.CAN_SUBMIT_DOCUMENTS, Relations.CAN_SIGN).map(r -> new Permissions.Check(r, FgaObject.member(m)))).toList();
        Set<Permissions.Check> yes = permissions.allowed(account, checks);
        Map<UUID, Count> r = new HashMap<>();
        items.forEach((member, of) -> {
            FgaObject who = FgaObject.member(member);
            if (yes.contains(new Permissions.Check(Relations.CAN_VIEW, who))) {
                int yours = (int) of.stream().filter(i -> i.familyTurn()
                        .filter(right -> yes.contains(new Permissions.Check(right, who))).isPresent()).count();
                r.put(member, new Count(DocumentData.upToDate(of), DocumentData.total(of), yours));
            }
        });
        return r;
    }

    @Override
    public Overview childDocuments(UUID memberId) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            access.requireFamily(account, me, memberId);
            access.requireSee(account, memberId);
            return overview(memberId);
        });
    }

    @Override
    public Detail childDocument(UUID memberId, UUID documentTypeId) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            access.requireFamily(account, me, memberId);
            access.requireSee(account, memberId);
            return detail(memberId, documentTypeId);
        });
    }

    @Override
    public Overview myDocuments() {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        return db.tx().inGroup(() -> overview(myRecord(account)));
    }

    @Override
    public Detail myDocument(UUID documentTypeId) {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        return db.tx().inGroup(() -> detail(myRecord(account), documentTypeId));
    }

    @Override
    public Upload startUpload(NewUpload u) {
        if (u == null || u.id() == null || u.memberId() == null || u.documentTypeId() == null) {
            throw new BusinessError("invalid-request", 400);
        }
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            access.requireFamily(account, me, u.memberId());
            access.requireDeliver(account, u.memberId());
            DocumentData.Membership m = data.membership(u.memberId()).orElseThrow(Reads::notFound);
            deliverable(u.documentTypeId(), m);
            return files.startUpload(account, u, m);
        });
    }

    @Override
    public Request submit(NewRequest r) {
        if (r == null || r.id() == null || r.memberId() == null || r.documentTypeId() == null || r.fileIds() == null
                || r.fileIds().isEmpty() || r.fileIds().size() > 10 || new HashSet<>(r.fileIds()).size() != r.fileIds().size()
                || r.fileIds().contains(null)) {
            throw new BusinessError("invalid-request", 400);
        }
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        // Access and a retry of a request already saved, before touching any file.
        Request saved = db.tx().inGroup(() -> {
            access.requireFamily(account, me, r.memberId());
            access.requireDeliver(account, r.memberId());
            return existing(r);
        });
        if (saved != null) {
            return saved;
        }
        files.check(r.fileIds(), r.memberId(), r.documentTypeId(), r.id());
        return db.tx().inGroup(() -> {
            UUID person = access.requireFamily(account, me, r.memberId());
            access.requireDeliver(account, r.memberId());
            // One open request per document: deliveries of the same document are served in turn.
            reads.block(DocumentData.key(r.memberId(), r.documentTypeId()));
            Request again = existing(r);
            if (again != null) {
                return again;
            }
            DocumentData.Membership m = data.membership(r.memberId()).orElseThrow(Reads::notFound);
            Documents.TypeInfo type = deliverable(r.documentTypeId(), m);
            checkExpiry(type.validity(), r.expiresOn(), reads.today());
            files.requireUsable(r.fileIds(), r.memberId(), r.documentTypeId(), r.id());
            var now = reads.now();
            UUID replaced = data.openRequest(r.memberId(), r.documentTypeId()).map(o -> {
                ChangeRequestStateMachine.check(o.status(), ChangeRequestStateMachine.WITHDRAWN);
                db.jdbc().sql("""
                        update change_request set status = 'withdrawn', resolved_at = ?, resolved_by = ?, replaced_by = ?,
                          version = version + 1 where id = ?""")
                        .params(now, account, r.id(), o.id()).update();
                outbox.publish(Event.of("groups.change-request-resolved.v1", resolved(o, ChangeRequestStateMachine.WITHDRAWN)));
                return o.id();
            }).orElse(null);
            db.jdbc().sql("""
                    insert into change_request (id, tenant_id, member_id, document_type_id, round_id, status, category, reviewer,
                      validity, account_id, on_behalf_of, submitted_file_ids, submitted_expires_on, submitted_at)
                    values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, 'submitted', ?, ?, ?, ?, ?, ?, ?, ?)""")
                    .params(r.id(), r.memberId(), r.documentTypeId(), m.roundId(), type.category(), type.reviewer(), type.validity(),
                            account, person, r.fileIds().toArray(UUID[]::new), r.expiresOn(), now)
                    .update();
            files.attach(r.fileIds(), r.id());
            Map<String, Object> event = new HashMap<>();
            event.put("changeRequestId", r.id());
            event.put("memberId", r.memberId());
            event.put("documentTypeId", r.documentTypeId());
            event.put("roundId", m.roundId());
            event.put("reviewer", type.reviewer());
            if (replaced != null) {
                event.put("replaces", replaced);
            }
            outbox.publish(Event.of("groups.change-request-submitted.v1", event));
            return data.view(data.request(r.id()).orElseThrow(), false);
        });
    }

    @Override
    public Request withdraw(UUID id) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            DocumentData.RequestRow r = data.requestForUpdate(id).orElseThrow(Reads::notFound);
            access.requireFamily(account, me, r.memberId());
            access.requireDeliver(account, r.memberId());
            if (ChangeRequestStateMachine.WITHDRAWN.equals(r.status())) {
                return data.view(r, false);
            }
            ChangeRequestStateMachine.check(r.status(), ChangeRequestStateMachine.WITHDRAWN);
            db.jdbc().sql("""
                    update change_request set status = 'withdrawn', resolved_at = ?, resolved_by = ?, version = version + 1
                    where id = ?""")
                    .params(reads.now(), account, id).update();
            outbox.publish(Event.of("groups.change-request-resolved.v1", resolved(r, ChangeRequestStateMachine.WITHDRAWN)));
            return data.view(data.request(id).orElseThrow(), false);
        });
    }

    @Override
    public Link link(UUID fileId) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            var e = files.visible(fileId).orElseThrow(Reads::notFound);
            UUID member = e.getKey().memberId();
            access.requireFamily(account, me, member);
            if (!access.familyCanOpen(account, member, e.getValue().category())) {
                throw new BusinessError("missing-right", 403, Map.of("right", "view"));
            }
            return files.issue(account, e.getKey(), e.getValue());
        });
    }

    // --- helpers ---

    private UUID myRecord(UUID account) {
        UUID person = reads.holderRecord(account).orElseThrow(() -> new BusinessError("not-a-holder", 404));
        if (!access.can(account, app.mikraal.access.api.Relations.HOLDER, person)) {
            throw new BusinessError("not-a-holder", 404);
        }
        return person;
    }

    private Overview overview(UUID member) {
        DocumentData.Membership m = data.membership(member).orElse(null);
        if (m == null) {
            return new Overview(member, 0, 0, List.of());
        }
        List<DocumentData.Item> items = data.items(m);
        UUID viewer = DocumentAccess.account();
        return new Overview(member, DocumentData.upToDate(items), DocumentData.total(items),
                items.stream().map(i -> data.document(i, viewer)).toList());
    }

    private Detail detail(UUID member, UUID typeId) {
        DocumentData.Membership m = data.membership(member).orElseThrow(Reads::notFound);
        DocumentData.Item item = data.items(m).stream().filter(i -> i.type().id().equals(typeId)).findFirst()
                .orElseThrow(Reads::notFound);
        List<Request> history = new ArrayList<>();
        data.requests("where member_id = ? and document_type_id = ? order by submitted_at desc, id desc", member, typeId)
                .forEach(q -> history.add(data.view(q, false)));
        history.sort(Comparator.comparing(Request::submittedAt).reversed());
        UUID viewer = DocumentAccess.account();
        List<app.mikraal.groups.api.Signatures.Signature> signed = signatures.signatures(member, typeId).stream()
                .map(x -> signatures.view(x, viewer)).toList();
        return new Detail(data.document(item, viewer), DocumentData.visibleTo(item.type().reviewer()), history, signed);
    }

    /** A type the member can deliver: not archived, of the "provide" class, and that applies or was requested. */
    private Documents.TypeInfo deliverable(UUID typeId, DocumentData.Membership m) {
        Documents.TypeInfo t = data.type(typeId).orElseThrow(Reads::notFound);
        if (!DocumentData.applies(t, m.sectionId()) && !data.requested(m.memberId(), typeId, m.roundId())) {
            throw Reads.notFound();
        }
        if (t.archived()) {
            throw new BusinessError("document-type-archived", 409);
        }
        if (!"provide".equals(t.documentClass())) {
            throw new BusinessError("invalid-request", 400);
        }
        return t;
    }

    /** A retry of a request already saved returns it; the same id for something else is a conflict. */
    private Request existing(NewRequest r) {
        return data.request(r.id()).map(q -> {
            if (!q.memberId().equals(r.memberId()) || !q.typeId().equals(r.documentTypeId())) {
                throw new BusinessError("conflict", 409);
            }
            return data.view(q, false);
        }).orElse(null);
    }

    static void checkExpiry(String validity, LocalDate expiresOn, LocalDate today) {
        boolean asks = "expiry-date".equals(validity);
        if (asks != (expiresOn != null)) {
            throw new BusinessError("expiry-date-required", 400);
        }
        if (expiresOn != null && !today.isBefore(expiresOn)) {
            throw new BusinessError("document-already-expired", 400);
        }
    }

    static Map<String, Object> resolved(DocumentData.RequestRow r, String status) {
        return Map.of("changeRequestId", r.id(), "memberId", r.memberId(), "documentTypeId", r.typeId(),
                "roundId", r.roundId(), "status", status);
    }
}
