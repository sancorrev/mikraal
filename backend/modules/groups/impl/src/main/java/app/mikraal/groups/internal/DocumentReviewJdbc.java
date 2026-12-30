package app.mikraal.groups.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.DocumentReview;
import app.mikraal.groups.api.Documents;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.navigation.Entry;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Package 05. Documents in the kraal web: the catalog of types, the inbox of change requests (approve, adjust,
 * reject) and requesting documents. Each request goes to the reviewer its type named when it was sent. What the
 * person cannot review answers 404, also with the direct link.
 */
class DocumentReviewJdbc implements DocumentReview {

    /** Who has an inbox of changes: whoever can be the reviewer of a document type (S55). Each one sees theirs. */
    static final Entry INBOX = new Entry(Set.of(Relations.COORDINATOR, Relations.SECRETARY), Set.of(Relations.COORDINATOR));
    /** What documents are asked for: the whole kraal knows, whoever manages them changes it. */
    static final Entry TYPES = new Entry(Set.of(Relations.MANAGE_DOCUMENT_TYPES), Set.of(Relations.VIEW_ROSTER));

    static final Set<String> REVIEWERS = java.util.Collections.unmodifiableSet(new java.util.HashSet<>(java.util.List.of("section_coordinator", "secretary", "group_coordinator")));
    static final Set<String> VALIDITIES = java.util.Collections.unmodifiableSet(new java.util.HashSet<>(java.util.List.of("round", "expiry-date", "permanent")));
    static final Set<String> CATEGORIES = java.util.Collections.unmodifiableSet(new java.util.HashSet<>(java.util.List.of("medical", "administrative")));
    static final Set<String> STATUSES = java.util.Collections.unmodifiableSet(new java.util.HashSet<>(java.util.List.of("submitted", "approved", "adjusted", "rejected", "withdrawn")));
    static final Set<String> ANSWER_KINDS = java.util.Collections.unmodifiableSet(new java.util.HashSet<>(java.util.List.of("acknowledge", "yes-no")));

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final DocumentData data;
    private final DocumentAccess access;
    private final DocumentFilesJdbc files;
    private final Permissions permissions;
    private final Entrances entrances;
    private final SignatureData signatures;
    private final ConsentTexts consents;

    DocumentReviewJdbc(ModuleDb db, Outbox outbox, Reads reads, DocumentData data, DocumentAccess access,
                       DocumentFilesJdbc files, Permissions permissions, Entrances entrances, SignatureData signatures, ConsentTexts consents) {
        this.signatures = signatures;
        this.consents = consents;
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.data = data;
        this.access = access;
        this.files = files;
        this.permissions = permissions;
        this.entrances = entrances;
    }

    // --- types ---

    @Override
    public List<Documents.TypeInfo> types(boolean archived) {
        entrances.require(DocumentAccess.account(), TYPES);
        return db.tx().inGroup(() -> data.types(archived));
    }

    @Override
    public Documents.TypeInfo createType(NewType t) {
        if (t == null || t.id() == null || blank(t.name(), 120) || blank(t.explanation(), 1000)
                || !("provide".equals(t.documentClass()) || DocumentData.READ_AND_SIGN.equals(t.documentClass()))
                || !CATEGORIES.contains(t.category()) || !REVIEWERS.contains(t.reviewer()) || !VALIDITIES.contains(t.validity())) {
            throw new BusinessError("invalid-request", 400);
        }
        boolean signed = DocumentData.READ_AND_SIGN.equals(t.documentClass());
        // Package 06: read-and-sign is administrative, never with an expiry date; a consent is signed again every round.
        if (signed ? !ANSWER_KINDS.contains(t.answerKind()) || !"administrative".equals(t.category())
                     || !signableValidity(t.answerKind(), t.validity())
                   : t.answerKind() != null) {
            throw new BusinessError("invalid-request", 400);
        }
        checkReviewer(t.category(), t.reviewer());
        UUID account = DocumentAccess.account();
        UUID tenant = CurrentContext.tenantRequired();
        permissions.require(account, Relations.MANAGE_DOCUMENT_TYPES, FgaObject.group(tenant));
        return db.tx().inGroup(() -> {
            reads.block(t.id());
            Optional<Documents.TypeInfo> existing = data.type(t.id());
            if (existing.isPresent()) {
                return existing.get();
            }
            UUID[] sections = sections(t.allSections(), t.sectionIds());
            Timestamp now = reads.now();
            db.jdbc().sql("""
                    insert into document_type (id, tenant_id, name, explanation, document_class, category, section_ids, reviewer,
                      requires_signature, validity, mandatory, created_at, updated_at, answer_kind)
                    values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                    .params(t.id(), t.name().trim(), t.explanation().trim(), t.documentClass(), t.category(), sections, t.reviewer(),
                            signed || t.requiresSignature(), t.validity(), t.mandatory(), now, now, t.answerKind())
                    .update();
            return data.type(t.id()).orElseThrow();
        });
    }

    @Override
    public Documents.TypeInfo updateType(UUID id, TypeChange c) {
        if (c == null || (c.name() != null && blank(c.name(), 120)) || (c.explanation() != null && blank(c.explanation(), 1000))
                || (c.reviewer() != null && !REVIEWERS.contains(c.reviewer()))
                || (c.validity() != null && !VALIDITIES.contains(c.validity()))
                || (c.allSections() == null && c.sectionIds() != null)) {
            throw new BusinessError("invalid-request", 400);
        }
        UUID account = DocumentAccess.account();
        UUID tenant = CurrentContext.tenantRequired();
        permissions.require(account, Relations.MANAGE_DOCUMENT_TYPES, FgaObject.group(tenant));
        return db.tx().inGroup(() -> {
            reads.block(id);
            Documents.TypeInfo t = data.type(id).orElseThrow(Reads::notFound);
            if (DocumentData.READ_AND_SIGN.equals(t.documentClass()) && c.validity() != null
                    && !signableValidity(t.answerKind(), c.validity())) {
                throw new BusinessError("invalid-request", 400);
            }
            String reviewer = c.reviewer() == null ? t.reviewer() : c.reviewer();
            checkReviewer(t.category(), reviewer);
            UUID[] sections = c.allSections() == null
                    ? (t.sectionIds() == null ? null : t.sectionIds().toArray(UUID[]::new))
                    : sections(c.allSections(), c.sectionIds());
            Timestamp now = reads.now();
            db.jdbc().sql("""
                    update document_type set name = ?, explanation = ?, section_ids = ?, reviewer = ?, requires_signature = ?,
                      validity = ?, mandatory = ?,
                      archived_at = case when ? then coalesce(archived_at, ?) when ? then null else archived_at end,
                      updated_at = ?, version = version + 1
                    where id = ?""")
                    .params(c.name() == null ? t.name() : c.name().trim(),
                            c.explanation() == null ? t.explanation() : c.explanation().trim(), sections, reviewer,
                            c.requiresSignature() == null ? t.requiresSignature() : c.requiresSignature(),
                            c.validity() == null ? t.validity() : c.validity(),
                            c.mandatory() == null ? t.mandatory() : c.mandatory(),
                            Boolean.TRUE.equals(c.archived()), now, Boolean.FALSE.equals(c.archived()), now, id)
                    .update();
            return data.type(id).orElseThrow();
        });
    }

    // --- inbox ---

    @Override
    public List<Summary> inbox(String status) {
        String s = status == null ? ChangeRequestStateMachine.SUBMITTED : status;
        if (!STATUSES.contains(s)) {
            throw new BusinessError("invalid-request", 400);
        }
        UUID account = DocumentAccess.account();
        entrances.require(account, INBOX);
        DocumentAccess.Reviewable can = access.reviewable(account);
        return db.tx().inGroup(() -> {
            List<Summary> r = new ArrayList<>();
            for (DocumentData.RequestRow q : data.requests("where status = ? order by submitted_at, id", s)) {
                if (can.can(q.memberId(), q.reviewer(), q.category())) {
                    r.add(summary(q));
                }
            }
            return r;
        });
    }

    @Override
    public Review review(UUID id) {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        return db.tx().inGroup(() -> review(visible(account, data.request(id))));
    }

    @Override
    public Review approve(UUID id) {
        return resolve(id, ChangeRequestStateMachine.APPROVED, null, null);
    }

    @Override
    public Review adjust(UUID id, Adjustment a) {
        if (a == null || a.fileIds() == null || a.fileIds().isEmpty() || a.fileIds().size() > 10 || a.fileIds().contains(null)
                || new HashSet<>(a.fileIds()).size() != a.fileIds().size()
                || (a.familyMessage() != null && a.familyMessage().length() > 1000)) {
            throw new BusinessError("invalid-request", 400);
        }
        return resolve(id, ChangeRequestStateMachine.ADJUSTED, a, a.familyMessage());
    }

    @Override
    public Review reject(UUID id, String familyMessage) {
        if (blank(familyMessage, 1000)) {
            throw new BusinessError("invalid-request", 400);
        }
        return resolve(id, ChangeRequestStateMachine.REJECTED, null, familyMessage.trim());
    }

    private Review resolve(UUID id, String to, Adjustment a, String message) {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        return db.tx().inGroup(() -> {
            // Locked: if two people resolve it at once, the second waits here and then sees it resolved.
            DocumentData.RequestRow q = visible(account, data.requestForUpdate(id));
            ChangeRequestStateMachine.check(q.status(), to);
            List<UUID> resultFiles = null;
            java.time.LocalDate resultExpiry = null;
            if (to.equals(ChangeRequestStateMachine.APPROVED)) {
                resultFiles = q.submittedFileIds();
                resultExpiry = q.submittedExpiresOn();
            } else if (to.equals(ChangeRequestStateMachine.ADJUSTED)) {
                if (!q.submittedFileIds().containsAll(a.fileIds())) {
                    throw new BusinessError("invalid-request", 400);
                }
                DocumentsJdbc.checkExpiry(q.validity(), a.expiresOn(), reads.today());
                resultFiles = a.fileIds();
                resultExpiry = a.expiresOn();
            }
            Timestamp now = reads.now();
            db.jdbc().sql("""
                    update change_request set status = ?, result_file_ids = ?, result_expires_on = ?, family_message = ?,
                      resolved_at = ?, resolved_by = ?, version = version + 1
                    where id = ?""")
                    .params(to, resultFiles == null ? null : resultFiles.toArray(UUID[]::new), resultExpiry, message, now, account, id)
                    .update();
            if (resultFiles != null) {
                // The new version becomes the current one; the previous one is closed, never overwritten.
                db.jdbc().sql("""
                        update document_version set valid_to = ? where member_id = ? and document_type_id = ? and valid_to is null""")
                        .params(now, q.memberId(), q.typeId()).update();
                db.jdbc().sql("""
                        insert into document_version (id, tenant_id, member_id, document_type_id, round_id, change_request_id,
                          category, reviewer, validity, file_ids, expires_on, valid_from)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                        .params(Ids.newId(), q.memberId(), q.typeId(), q.roundId(), q.id(), q.category(), q.reviewer(),
                                q.validity(), resultFiles.toArray(UUID[]::new), resultExpiry, now)
                        .update();
            }
            outbox.publish(Event.of("groups.change-request-resolved.v1", DocumentsJdbc.resolved(q, to)));
            return review(data.request(id).orElseThrow());
        });
    }

    // --- requesting documents ---

    @Override
    public List<RequestOption> requestOptions(List<UUID> memberIds) {
        requireTargets(memberIds);
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        return db.tx().inGroup(() -> {
            List<DocumentData.Membership> ms = data.memberships(memberIds);
            if (ms.size() != memberIds.size() || !canAll(account, Relations.VIEW_IN_KRAAL, memberIds)) {
                throw Reads.notFound();
            }
            Map<UUID, Set<UUID>> settled = data.settled(ms);
            return data.types(false).stream().filter(t -> canBeAskedTogether(t, ms))
                    .filter(t -> canAll(account, DocumentAccess.reviewRelation(t.reviewer()), memberIds))
                    .map(t -> {
                        Set<UUID> have = settled.getOrDefault(t.id(), Set.of());
                        return new RequestOption(t.id(), t.name(), t.documentClass(),
                                memberIds.stream().filter(m -> !have.contains(m)).toList(), memberIds.stream().filter(have::contains).toList());
                    }).toList();
        });
    }

    /**
     * One to be signed without a published text would reach nobody, and in a section it is not for its text may lack the
     * wording of whoever would read it (S377).
     */
    private static boolean canBeAskedTogether(Documents.TypeInfo t, List<DocumentData.Membership> members) {
        return !DocumentData.READ_AND_SIGN.equals(t.documentClass())
                || (t.currentTextVersion() != null && members.stream().allMatch(m -> DocumentData.applies(t, m.sectionId())));
    }

    private boolean canAll(UUID account, String relation, List<UUID> members) {
        return access.which(account, relation, members).size() == members.size();
    }

    private static void requireTargets(List<UUID> memberIds) {
        if (memberIds == null || memberIds.isEmpty() || memberIds.size() > 200 || memberIds.contains(null)
                || new HashSet<>(memberIds).size() != memberIds.size()) {
            throw new BusinessError("invalid-request", 400);
        }
    }

    @Override
    public DocumentRequest request(NewDocumentRequest r) {
        if (r == null || r.id() == null || r.documentTypeId() == null) {
            throw new BusinessError("invalid-request", 400);
        }
        requireTargets(r.memberIds());
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        return db.tx().inGroup(() -> {
            reads.block(r.id());
            Optional<DocumentRequest> saved = savedRequest(r);
            if (saved.isPresent()) {
                if (!saved.get().documentTypeId().equals(r.documentTypeId())) {
                    throw new BusinessError("conflict", 409);
                }
                return saved.get();
            }
            Documents.TypeInfo t = data.type(r.documentTypeId()).orElseThrow(Reads::notFound);
            if (t.archived()) {
                throw new BusinessError("document-type-archived", 409);
            }
            List<DocumentData.Membership> ms = data.memberships(r.memberIds());
            // All or nothing: a member they cannot review (or from another group) and nothing is requested.
            if (ms.size() != r.memberIds().size() || !canAll(account, DocumentAccess.reviewRelation(t.reviewer()), r.memberIds())) {
                throw Reads.notFound();
            }
            Timestamp now = reads.now();
            Set<UUID> settled = data.settled(ms).getOrDefault(t.id(), Set.of());
            for (DocumentData.Membership m : ms) {
                if (settled.contains(m.memberId())) {
                    continue;
                }
                db.jdbc().sql("""
                        insert into document_request (id, tenant_id, member_id, document_type_id, round_id, account_id, requested_at)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?)""")
                        .params(r.id(), m.memberId(), t.id(), m.roundId(), account, now).update();
                outbox.publish(Event.of("groups.document-requested.v1", Map.of("documentRequestId", r.id(),
                        "memberId", m.memberId(), "documentTypeId", t.id(), "roundId", m.roundId())));
            }
            // With nobody left to ask there is nothing to save: repeating it would look again.
            return savedRequest(r).orElseGet(() -> new DocumentRequest(r.id(), t.id(), List.of(), r.memberIds(), now.toInstant()));
        });
    }

    private Optional<DocumentRequest> savedRequest(NewDocumentRequest r) {
        List<Object[]> rows = db.jdbc().sql("""
                select document_type_id, member_id, requested_at from document_request where id = ? order by member_id""")
                .param(r.id()).query((rs, n) -> new Object[] {rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                        rs.getTimestamp(3).toInstant()}).list();
        if (rows.isEmpty()) {
            return Optional.empty();
        }
        List<UUID> asked = rows.stream().map(o -> (UUID) o[1]).toList();
        return Optional.of(new DocumentRequest(r.id(), (UUID) rows.get(0)[0], asked,
                r.memberIds().stream().filter(m -> !asked.contains(m)).toList(), (Instant) rows.get(0)[2]));
    }

    // --- a member's documents ---

    @Override
    public MemberDocuments memberDocuments(UUID memberId) {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        return db.tx().inGroup(() -> {
            reads.person(memberId).orElseThrow(Reads::notFound);
            if (!access.can(account, Relations.VIEW_IN_KRAAL, memberId)) {
                throw Reads.notFound();
            }
            DocumentData.Membership m = data.membership(memberId).orElse(null);
            if (m == null) {
                return new MemberDocuments(memberId, 0, 0, List.of());
            }
            List<DocumentData.Item> items = data.items(m);
            List<MemberDocument> docs = new ArrayList<>();
            for (DocumentData.Item i : items) {
                DocumentData.VersionRow v = i.current();
                DocumentData.RequestRow o = i.open();
                boolean seesCurrent = v != null && access.canReview(account, memberId, v.reviewer(), v.category());
                boolean seesOpen = o != null && access.canReview(account, memberId, o.reviewer(), o.category());
                docs.add(new MemberDocument(i.type(), i.status(), i.requested(), i.counts(), o != null,
                        seesOpen ? o.id() : null, seesCurrent ? data.content(v.fileIds(), v.expiresOn()) : null,
                        signatures.view(i.signature(), account)));
            }
            return new MemberDocuments(memberId, DocumentData.upToDate(items), DocumentData.total(items), docs);
        });
    }

    @Override
    public Documents.Link link(UUID fileId) {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        return db.tx().inGroup(() -> {
            var e = files.visible(fileId).orElseThrow(Reads::notFound);
            DocumentData.RequestRow r = e.getValue();
            if (!access.canReview(account, e.getKey().memberId(), r.reviewer(), r.category())) {
                throw Reads.notFound();
            }
            return files.issue(account, e.getKey(), r);
        });
    }

    // --- helpers ---

    private DocumentData.RequestRow visible(UUID account, Optional<DocumentData.RequestRow> q) {
        return q.filter(r -> access.canReview(account, r.memberId(), r.reviewer(), r.category())).orElseThrow(Reads::notFound);
    }

    private Summary summary(DocumentData.RequestRow q) {
        Reads.Person p = reads.personOrError(q.memberId());
        Documents.TypeInfo t = data.type(q.typeId()).orElseThrow();
        DocumentData.Membership m = data.membership(q.memberId()).orElse(null);
        Optional<DocumentData.VersionRow> current = data.currentVersion(q.memberId(), q.typeId());
        String status = m == null ? Documents.MISSING
                : DocumentStates.status(current.map(DocumentData.VersionRow::state).orElse(null), m.roundId(),
                        data.openRequest(q.memberId(), q.typeId()).isPresent(), reads.today());
        return new Summary(q.id(), q.status(), q.submittedAt(), p.id(), p.name(), p.surnames(),
                m == null ? null : data.section(m.sectionId()), t.id(), t.name(), q.category(),
                current.filter(v -> !v.changeRequestId().equals(q.id())).isPresent(), status);
    }

    private Review review(DocumentData.RequestRow q) {
        Optional<DocumentData.VersionRow> current = data.currentVersion(q.memberId(), q.typeId())
                .filter(v -> !v.changeRequestId().equals(q.id()));
        // For a resolved request, "current" is the version that was current while it was reviewed only if still so.
        return new Review(summary(q), data.view(q, true), data.name(q.onBehalfOf()).orElse(null),
                current.map(v -> data.view(v, data.request(v.changeRequestId()).orElse(null))).orElse(null), q.version());
    }

    private UUID[] sections(boolean all, List<UUID> ids) {
        if (all) {
            if (ids != null && !ids.isEmpty()) {
                throw new BusinessError("invalid-request", 400);
            }
            return null;
        }
        if (ids == null || ids.isEmpty() || ids.contains(null)) {
            throw new BusinessError("invalid-request", 400);
        }
        Set<UUID> mine = new HashSet<>(db.jdbc().sql("select id from section").query(UUID.class).list());
        if (!mine.containsAll(ids)) {
            throw Reads.notFound();
        }
        return new LinkedHashSet<>(ids).toArray(UUID[]::new);
    }

    private static boolean signableValidity(String answerKind, String validity) {
        return "yes-no".equals(answerKind) ? "round".equals(validity) : "round".equals(validity) || "permanent".equals(validity);
    }

    // --- texts to sign (package 06) ---

    @Override
    public TextVersion publishText(UUID documentTypeId, NewText n) {
        if (n == null || n.id() == null) {
            throw new BusinessError("invalid-request", 400);
        }
        UUID account = DocumentAccess.account();
        UUID tenant = CurrentContext.tenantRequired();
        permissions.require(account, Relations.MANAGE_DOCUMENT_TYPES, FgaObject.group(tenant));
        return db.tx().inGroup(() -> {
            reads.block(documentTypeId);
            Documents.TypeInfo t = data.type(documentTypeId).orElseThrow(Reads::notFound);
            Optional<SignatureData.TextRow> existing = signatures.text(n.id());
            if (existing.isPresent()) {
                if (!existing.get().typeId().equals(documentTypeId)) {
                    throw new BusinessError("conflict", 409);
                }
                return textVersion(existing.get());
            }
            if (!DocumentData.READ_AND_SIGN.equals(t.documentClass())) {
                throw new BusinessError("not-read-and-sign", 409);
            }
            if (t.archived()) {
                throw new BusinessError("document-type-archived", 409);
            }
            consents.validate(n.texts(), reachesAdults(t));
            int version = signatures.head(documentTypeId).map(h -> h.version() + 1).orElse(1);
            signatures.insertText(n.id(), documentTypeId, version, n.requiresNewSignature(), account, n.texts());
            outbox.publish(Event.of("groups.text-published.v1", Map.of("documentTypeId", documentTypeId.toString(),
                    "textId", n.id().toString(), "version", version, "requiresNewSignature", n.requiresNewSignature())));
            return textVersion(signatures.text(n.id()).orElseThrow());
        });
    }

    @Override
    public List<TextVersion> textVersions(UUID documentTypeId) {
        types(false);
        return db.tx().inGroup(() -> {
            data.type(documentTypeId).orElseThrow(Reads::notFound);
            return signatures.texts(documentTypeId).stream().map(this::textVersion).toList();
        });
    }

    private TextVersion textVersion(SignatureData.TextRow r) {
        return new TextVersion(r.id(), r.typeId(), r.version(), r.requiresNewSignature(), r.publishedAt(), signatures.grouped(r.id()));
    }

    /** All sections, or the rovers (17 to 21): the adult and on-behalf wordings are needed. */
    private boolean reachesAdults(Documents.TypeInfo t) {
        if (t.sectionIds() == null) {
            return true;
        }
        return db.jdbc().sql("select exists (select 1 from section where id = any(?) and type = 'rovers')")
                .param(t.sectionIds().toArray(UUID[]::new)).query(Boolean.class).single();
    }

    private static void checkReviewer(String category, String reviewer) {
        if (DocumentAccess.MEDICAL.equals(category) && "secretary".equals(reviewer)) {
            throw new BusinessError("reviewer-not-allowed", 400);
        }
    }

    private static boolean blank(String s, int max) {
        return s == null || s.isBlank() || s.trim().length() > max;
    }
}
