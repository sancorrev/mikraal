package app.mikraal.groups.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Forbidden;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.HealthRecords;
import app.mikraal.groups.api.Signatures;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.encryption.UnreadableData;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.language.Language;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 07. The health record in the groups schema. The content is one encrypted JSON document per row, with the
 * group and round key; it is decrypted only after the access has been recorded, and never leaves this class except
 * in the answer to whoever may see it. No content in events, errors or logs.
 */
final class HealthRecordsJdbc implements HealthRecords {

    static final String AUDIT_DATA = "health.record";
    static final String READ = "read";
    static final String COPIED = "copied";
    static final String DENIED = "denied";
    static final String UPDATE = "update";
    static final String SECTION_COORDINATOR = "section_coordinator";
    static final String GROUP_COORDINATOR = "group_coordinator";
    private static final String POSITION = "position:";

    private static final String SUBMITTED = "submitted";
    private static final String APPROVED = "approved";
    private static final String ADJUSTED = "adjusted";
    private static final String REJECTED = "rejected";

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final DocumentData data;
    private final DocumentAccess access;
    private final Accounts accounts;
    private final Permissions permissions;
    private final FieldEncryption encryption;
    private final FilledHealthRecords filled;
    private final Audit audit;
    private final ConsentTexts texts;
    private final JsonMapper json;

    HealthRecordsJdbc(ModuleDb db, Outbox outbox, Reads reads, DocumentData data, DocumentAccess access, Accounts accounts,
                      Permissions permissions, FieldEncryption encryption, FilledHealthRecords filled, Audit audit, ConsentTexts texts,
                      JsonMapper json) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.data = data;
        this.access = access;
        this.accounts = accounts;
        this.permissions = permissions;
        this.encryption = encryption;
        this.filled = filled;
        this.audit = audit;
        this.texts = texts;
        this.json = json;
    }

    @Override
    public Map<UUID, Boolean> filled(Collection<UUID> members) {
        Set<UUID> open = permissions.membersWith(DocumentAccess.account(), Relations.VIEW_HEALTH, members);
        if (open.isEmpty()) {
            return Map.of();
        }
        Set<UUID> with = db.tx().readOnly(() -> filled.among(open));
        return open.stream().collect(Collectors.toMap(m -> m, with::contains));
    }

    // --- rows ---

    record RequestRow(UUID id, UUID memberId, UUID roundId, String status, byte[] content, byte[] result,
                      byte[] familyMessage, UUID accountId, UUID submitterPersonId, String capacity, Instant submittedAt,
                      Instant resolvedAt, UUID resolverPersonId) {
    }

    record VersionRow(UUID id, UUID memberId, UUID changeRequestId, byte[] content, String outcome, UUID reviewerPersonId,
                      Instant reviewedAt) {
    }

    private static final String REQUEST_COLUMNS = """
            select id, member_id, round_id, status, content, result, family_message, account_id, submitter_person_id,
                   capacity, submitted_at, resolved_at, resolver_person_id from health_change_request\s""";

    private static RequestRow request(ResultSet rs, int n) throws SQLException {
        return new RequestRow(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                rs.getString(4), rs.getBytes(5), rs.getBytes(6), rs.getBytes(7), rs.getObject(8, UUID.class),
                rs.getObject(9, UUID.class), rs.getString(10), rs.getTimestamp(11).toInstant(), instant(rs.getTimestamp(12)),
                rs.getObject(13, UUID.class));
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }

    private Optional<RequestRow> requestRow(UUID id, boolean lock) {
        return db.jdbc().sql(REQUEST_COLUMNS + "where id = ?" + (lock ? " for update" : "")).param(id).query(HealthRecordsJdbc::request)
                .optional();
    }

    private Optional<RequestRow> openRequest(UUID member) {
        return db.jdbc().sql(REQUEST_COLUMNS + "where member_id = ? and status = 'submitted'").param(member)
                .query(HealthRecordsJdbc::request).optional();
    }

    private Optional<RequestRow> lastResolution(UUID member) {
        return db.jdbc().sql(REQUEST_COLUMNS + """
                where member_id = ? and status in ('approved', 'adjusted', 'rejected') order by resolved_at desc, id desc limit 1""")
                .param(member).query(HealthRecordsJdbc::request).optional();
    }

    private Optional<VersionRow> currentVersion(UUID member) {
        return db.jdbc().sql("""
                select id, member_id, change_request_id, content, outcome, reviewer_person_id, reviewed_at
                from health_record_version where member_id = ? and valid_to is null""")
                .param(member)
                .query((rs, n) -> new VersionRow(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                        rs.getObject(3, UUID.class), rs.getBytes(4), rs.getString(5), rs.getObject(6, UUID.class),
                        rs.getTimestamp(7).toInstant()))
                .optional();
    }

    // --- encryption ---

    private static FieldEncryption.Location at(String table, String column, UUID id) {
        return new FieldEncryption.Location(table, column, id);
    }

    private byte[] seal(UUID round, Content c, FieldEncryption.Location where) {
        return encryption.encrypt(round, json.writeValueAsString(c), where);
    }

    private Content open(byte[] sealed, FieldEncryption.Location where) {
        return json.readValue(encryption.decrypt(sealed, where), Content.class);
    }

    private Content submitted(RequestRow q) {
        return open(q.content(), at("health_change_request", "content", q.id()));
    }

    private Content result(RequestRow q) {
        return q.result() == null ? null : open(q.result(), at("health_change_request", "result", q.id()));
    }

    private String message(RequestRow q) {
        return q.familyMessage() == null ? null
                : encryption.decrypt(q.familyMessage(), at("health_change_request", "family_message", q.id()));
    }

    private Content content(VersionRow v) {
        return open(v.content(), at("health_record_version", "content", v.id()));
    }

    // --- family ---

    @Override
    public FamilyRecord record(UUID memberId, Language language) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            UUID person = access.requireFamily(account, me, memberId);
            requireFamilyView(account, memberId);
            return familyRecord(account, person, memberId, language);
        });
    }

    @Override
    public FamilyRecord myRecord(Language language) {
        UUID account = DocumentAccess.account();
        return db.tx().inGroup(() -> {
            UUID person = myRecord(account);
            return familyRecord(account, person, person, language);
        });
    }

    private FamilyRecord familyRecord(UUID account, UUID person, UUID memberId, Language language) {
        // A copy of the data is not somebody looking at the record: whoever confirms it «unchanged» still has to open it.
        boolean copying = CurrentContext.get().map(c -> DataExportsJdbc.COPYING.equals(c.onBehalfOf())).orElse(false);
        recordAccess(person.equals(memberId) ? "link:holder" : "link:guardian", memberId, copying ? COPIED : READ);
        boolean[] unreadable = {false};
        Version approved = currentVersion(memberId).map(v -> readable(unreadable, () -> version(v))).orElse(null);
        Change pending = openRequest(memberId).map(q -> readable(unreadable, () -> familyChange(q))).orElse(null);
        Change last = lastResolution(memberId).map(q -> readable(unreadable, () -> familyChange(q))).orElse(null);
        String wording = SignaturesJdbc.wordingFor(capacity(person, memberId));
        Map.Entry<String, String> shown = texts.healthDeclaration(language, wording);
        Declaration declaration = new Declaration(texts.healthDeclaration().version(), shown.getKey(), wording,
                shown.getValue(), SignatureData.sha256(shown.getValue()));
        List<SuggestedContact> suggested = reads.guardians(memberId).stream()
                .sorted(Comparator.comparing((Reads.CurrentGuardian g) -> g.contactOrder() == null ? Integer.MAX_VALUE : g.contactOrder()))
                .map(g -> new SuggestedContact(g.name(), g.surnames(), g.relationship())).toList();
        return new FamilyRecord(memberId, approved, pending, last, activeForm(), suggested, declaration,
                access.can(account, Relations.CAN_SUBMIT_DOCUMENTS, memberId), unreadable[0]);
    }

    private static <T> T readable(boolean[] unreadable, Supplier<T> read) {
        try {
            return read.get();
        } catch (UnreadableData e) {
            unreadable[0] = true;
            return null;
        }
    }

    @Override
    public Change submit(UUID memberId, NewChange change) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            UUID person = access.requireFamily(account, me, memberId);
            return doSubmit(account, person, memberId, change);
        });
    }

    @Override
    public Change submitMine(NewChange change) {
        UUID account = DocumentAccess.account();
        return db.tx().inGroup(() -> {
            UUID person = myRecord(account);
            return doSubmit(account, person, person, change);
        });
    }

    private Change doSubmit(UUID account, UUID person, UUID memberId, NewChange n) {
        if (n == null || n.id() == null) {
            throw HealthContentRules.invalid(List.of("id"));
        }
        requireFamilyView(account, memberId);
        if (!access.can(account, Relations.CAN_SUBMIT_DOCUMENTS, memberId)) {
            throw new BusinessError("missing-right", 403, Map.of("right", "documents"));
        }
        // Submissions for the same member are served in turn.
        reads.block("health/" + memberId);
        Optional<RequestRow> existing = requestRow(n.id(), false);
        if (existing.isPresent()) {
            // A retry of the same submission returns it; an id already used for something else is refused.
            if (!existing.get().memberId().equals(memberId) || !existing.get().accountId().equals(account)) {
                throw new BusinessError("invalid-request", 400);
            }
            return familyChange(existing.get());
        }
        Content content = HealthContentRules.validate(n.content(), activeKinds());
        String capacity = capacity(person, memberId);
        checkDeclaration(n, capacity);
        DocumentData.Membership m = data.membership(memberId).orElseThrow(Reads::notFound);
        Timestamp now = reads.now();
        db.jdbc().sql("update health_change_request set status = 'withdrawn', version = version + 1 where member_id = ? and status = 'submitted'")
                .param(memberId).update();
        db.jdbc().sql("""
                insert into health_change_request (id, tenant_id, member_id, round_id, status, content, account_id,
                  submitter_person_id, capacity, declaration_version, declaration_language, declaration_wording,
                  declaration_sha256, app_version, submitted_at)
                values (?, ?, ?, ?, 'submitted', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                .params(n.id(), CurrentContext.tenantRequired(), memberId, m.roundId(),
                        seal(m.roundId(), content, at("health_change_request", "content", n.id())), account, person, capacity,
                        n.declarationVersion(), n.language(), n.wording(), n.sha256(), appVersion(n.appVersion()), now)
                .update();
        recordAccess(person.equals(memberId) ? "link:holder" : "link:guardian", memberId, UPDATE);
        outbox.publish(Event.of("groups.health-change-submitted.v1",
                Map.of("changeRequestId", n.id().toString(), "memberId", memberId.toString())));
        return familyChange(requestRow(n.id(), false).orElseThrow());
    }

    private static String appVersion(String v) {
        return v == null ? null : v.length() > 40 ? v.substring(0, 40) : v;
    }

    /** The exact declaration text that was shown: current version, a language it exists in and the right wording. */
    private void checkDeclaration(NewChange n, String capacity) {
        if (n.declarationVersion() == null || n.language() == null || n.wording() == null || n.sha256() == null) {
            throw HealthContentRules.invalid(List.of("declaration"));
        }
        if (!texts.healthDeclaration().version().equals(n.declarationVersion())) {
            throw new BusinessError("text-version-outdated", 409, Map.of("currentVersion", texts.healthDeclaration().version()));
        }
        String expected = SignaturesJdbc.wordingFor(capacity);
        Optional<String> shown = texts.healthDeclarationWording(n.language(), n.wording());
        if (!expected.equals(n.wording()) || shown.isEmpty() || !SignatureData.sha256(shown.get()).equals(n.sha256())) {
            throw new BusinessError("text-mismatch", 400);
        }
    }

    @Override
    public List<Access> accesses(UUID memberId) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        db.tx().inGroup(() -> {
            access.requireFamily(account, me, memberId);
            requireFamilyView(account, memberId);
        });
        return accessList(memberId);
    }

    @Override
    public List<Access> myAccesses() {
        UUID account = DocumentAccess.account();
        return accessList(db.tx().inGroup(() -> myRecord(account)));
    }

    /** Openings by the group's positions, with the person behind each account. */
    private List<Access> accessList(UUID memberId) {
        List<Audit.Entry> entries = audit.entries(memberId, AUDIT_DATA, READ).stream()
                .filter(e -> e.onBehalfOf() != null && e.onBehalfOf().startsWith(POSITION) && e.accountId() != null).toList();
        if (entries.isEmpty()) {
            return List.of();
        }
        List<UUID> kraal = db.tx().inGroup(() -> db.jdbc().sql("select distinct person_id from position").query(UUID.class).list());
        Map<UUID, UUID> personOfAccount = new HashMap<>();
        accounts.accountsOfPeople(kraal).forEach((p, a) -> personOfAccount.put(a, p));
        return db.tx().inGroup(() -> {
            List<Access> r = new ArrayList<>();
            for (Audit.Entry e : entries) {
                Optional<Reads.Person> p = Optional.ofNullable(personOfAccount.get(e.accountId())).flatMap(reads::person);
                r.add(new Access(e.occurredAt(), p.map(Reads.Person::name).orElse(""), p.map(Reads.Person::surnames).orElse(""),
                        e.onBehalfOf().substring(POSITION.length())));
            }
            return r;
        });
    }

    // --- kraal ---

    @Override
    public KraalRecord kraalRecord(UUID memberId) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            reads.person(memberId).orElseThrow(Reads::notFound);
            String position = requireKraalView(account, me, memberId);
            recordAccess(position, memberId, READ);
            boolean[] unreadable = {false};
            Version approved = currentVersion(memberId).map(v -> readable(unreadable, () -> version(v))).orElse(null);
            Optional<RequestRow> pending = openRequest(memberId);
            return new KraalRecord(memberId, approved, pending.map(RequestRow::id).orElse(null),
                    pending.map(RequestRow::submittedAt).orElse(null), activeForm(), unreadable[0]);
        });
    }

    /** Whose changes the account reviews (S76). The inbox and its number in the kraal summary (package 09) both decide here. */
    static Set<UUID> reviewable(UUID account, Permissions permissions) {
        Set<UUID> r = new HashSet<>(permissions.objectsWith(account, Relations.REVIEW_AS_SECTION_COORDINATOR, "member"));
        r.retainAll(permissions.objectsWith(account, Relations.VIEW_HEALTH, "member"));
        return r;
    }

    @Override
    public List<ChangeSummary> inbox() {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        Set<UUID> reviewable = reviewable(account, permissions);
        if (reviewable.isEmpty() && permissions.objectsWith(account, Relations.VIEW_ROSTER, "section").isEmpty()) {
            throw new Forbidden();
        }
        return db.tx().inGroup(() -> {
            List<RequestRow> open = db.jdbc().sql(REQUEST_COLUMNS + "where status = 'submitted' order by submitted_at, id")
                    .query(HealthRecordsJdbc::request).list();
            List<ChangeSummary> r = new ArrayList<>();
            for (RequestRow q : open) {
                if (!reviewable.contains(q.memberId())) {
                    continue;
                }
                Reads.Person p = reads.personOrError(q.memberId());
                r.add(new ChangeSummary(q.id(), q.submittedAt(), q.memberId(), p.name(), p.surnames(),
                        reads.section(q.memberId()).orElse(null)));
            }
            return r;
        });
    }

    @Override
    public Change change(UUID id) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            RequestRow q = requestRow(id, false).orElseThrow(Reads::notFound);
            String position = requireKraalView(account, me, q.memberId());
            recordAccess(position, q.memberId(), READ);
            return kraalChange(account, q);
        });
    }

    @Override
    public Change approve(UUID id) {
        return resolve(id, APPROVED, null, null);
    }

    @Override
    public Change adjust(UUID id, Content content, String familyMessage) {
        if (familyMessage != null && (familyMessage.isBlank() || familyMessage.length() > 1000)) {
            throw HealthContentRules.invalid(List.of("familyMessage"));
        }
        return resolve(id, ADJUSTED, content, familyMessage);
    }

    @Override
    public Change reject(UUID id, String familyMessage) {
        if (familyMessage == null || familyMessage.isBlank() || familyMessage.length() > 1000) {
            throw HealthContentRules.invalid(List.of("familyMessage"));
        }
        return resolve(id, REJECTED, null, familyMessage);
    }

    private Change resolve(UUID id, String to, Content adjusted, String familyMessage) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            // Locks the request: two people deciding at once are served in turn, and only the first counts.
            RequestRow q = requestRow(id, true).orElseThrow(Reads::notFound);
            String position = requireKraalView(account, me, q.memberId());
            if (!access.can(account, Relations.REVIEW_AS_SECTION_COORDINATOR, q.memberId())) {
                recordAccess(null, q.memberId(), DENIED);
                throw new Forbidden();
            }
            if (!SUBMITTED.equals(q.status())) {
                throw new BusinessError("change-request-already-resolved", 409);
            }
            recordAccess(position, q.memberId(), UPDATE);
            Content kept;
            try {
                kept = ADJUSTED.equals(to) ? HealthContentRules.validate(adjusted, activeKinds())
                        : APPROVED.equals(to) ? submitted(q) : null;
            } catch (UnreadableData e) {
                throw new BusinessError("health-record-unreadable", 410);
            }
            UUID resolver = me.stream().findFirst().orElse(null);
            Timestamp now = reads.now();
            UUID round = FieldEncryption.roundOf(q.content());
            db.jdbc().sql("""
                    update health_change_request set status = ?, result = ?, family_message = ?, resolved_at = ?,
                      resolved_by = ?, resolver_person_id = ?, version = version + 1
                    where id = ?""")
                    .params(to, ADJUSTED.equals(to) ? seal(round, kept, at("health_change_request", "result", id)) : null,
                            familyMessage == null ? null
                                    : encryption.encrypt(round, familyMessage, at("health_change_request", "family_message", id)),
                            now, account, resolver, id)
                    .update();
            if (kept != null) {
                // The new version becomes the current one; the previous one is closed, never overwritten.
                db.jdbc().sql("update health_record_version set valid_to = ? where member_id = ? and valid_to is null")
                        .params(now, q.memberId()).update();
                UUID version = Ids.newId();
                db.jdbc().sql("""
                        insert into health_record_version (id, tenant_id, member_id, round_id, change_request_id, content,
                          outcome, reviewer_person_id, reviewed_at, valid_from)
                        values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                        .params(version, CurrentContext.tenantRequired(), q.memberId(), round, id,
                                seal(round, kept, at("health_record_version", "content", version)), to, resolver, now, now)
                        .update();
                outbox.publish(Event.of("groups.health-record-updated.v1", Map.of("versionId", version.toString(),
                        "changeRequestId", id.toString(), "memberId", q.memberId().toString())));
            }
            // The same event as a change of data, whatever was decided: not even the area is told outside (package 11).
            outbox.publish(MemberDataChangesJdbc.resolved(id, q.memberId()));
            return kraalChange(account, requestRow(id, false).orElseThrow());
        });
    }

    @Override
    public Form form() {
        UUID account = DocumentAccess.account();
        UUID tenant = CurrentContext.tenantRequired();
        if (!permissions.can(account, Relations.MANAGE_HEALTH_FORM, FgaObject.group(tenant))
                && permissions.objectsWith(account, Relations.VIEW_ROSTER, "section").isEmpty()) {
            throw new Forbidden();
        }
        return db.tx().inGroup(this::activeForm);
    }

    @Override
    public Form changeForm(Form form) {
        UUID account = DocumentAccess.account();
        UUID tenant = CurrentContext.tenantRequired();
        permissions.require(account, Relations.MANAGE_HEALTH_FORM, FgaObject.group(tenant));
        HealthContentRules.validateForm(form);
        return db.tx().inGroup(() -> {
            reads.block("health-form");
            Map<UUID, String> known = new HashMap<>();
            db.jdbc().sql("select id, kind from health_form_field").query((rs, n) -> known.put(rs.getObject(1, UUID.class),
                    rs.getString(2))).list();
            List<String> bad = new ArrayList<>();
            for (int i = 0; i < form.fields().size(); i++) {
                Field f = form.fields().get(i);
                // A field is never reused for something else: its kind cannot change.
                if (known.containsKey(f.id()) && !known.get(f.id()).equals(f.kind())) {
                    bad.add("fields[" + i + "].kind");
                }
            }
            if (!bad.isEmpty()) {
                throw HealthContentRules.invalid(bad);
            }
            Timestamp now = reads.now();
            Set<UUID> kept = new HashSet<>();
            form.fields().forEach(f -> kept.add(f.id()));
            db.jdbc().sql("update health_form_field set removed_at = ? where removed_at is null and not (id = any(?))")
                    .params(now, kept.toArray(UUID[]::new)).update();
            for (int i = 0; i < form.fields().size(); i++) {
                Field f = form.fields().get(i);
                db.jdbc().sql("""
                        insert into health_form_field (id, tenant_id, label, kind, position, created_at)
                        values (?, ?, ?, ?, ?, ?)
                        on conflict (id) do update set label = excluded.label, position = excluded.position, removed_at = null
                        where health_form_field.tenant_id = excluded.tenant_id""")
                        .params(f.id(), tenant, f.label(), f.kind(), i, now).update();
            }
            return activeForm();
        });
    }

    // --- rules ---

    private UUID myRecord(UUID account) {
        UUID person = reads.holderRecord(account).orElseThrow(() -> new BusinessError("not-a-holder", 404));
        if (!access.can(account, Relations.HOLDER, person)) {
            throw new BusinessError("not-a-holder", 404);
        }
        return person;
    }

    private void requireFamilyView(UUID account, UUID memberId) {
        if (!access.can(account, Relations.VIEW_HEALTH, memberId)) {
            throw new BusinessError("missing-right", 403, Map.of("right", "view"));
        }
    }

    /**
     * The kraal sees health data only with {@code view_health}; a denied attempt is recorded and answered 403. Returns
     * the position the access is made on behalf of: what the decision allowed, described from the group's positions.
     */
    private String requireKraalView(UUID account, Set<UUID> me, UUID memberId) {
        if (!access.can(account, Relations.VIEW_HEALTH, memberId)) {
            recordAccess(null, memberId, DENIED);
            throw new Forbidden();
        }
        Timestamp now = reads.now();
        boolean groupCoordinator = !me.isEmpty() && db.jdbc().sql("""
                select count(*) from position where person_id = any(?) and type = 'group-coordinator'
                  and valid_from <= ? and (valid_to is null or valid_to > ?)""")
                .params(me.toArray(UUID[]::new), now, now).query(Long.class).single() > 0;
        return POSITION + (groupCoordinator ? GROUP_COORDINATOR : SECTION_COORDINATOR);
    }

    /** Audited in its own transaction, before anything is shown: if it fails, nothing is shown. */
    private void recordAccess(String onBehalfOf, UUID memberId, String action) {
        app.mikraal.platform.context.Context ctx = CurrentContext.get().orElseThrow(Forbidden::new);
        CurrentContext.with(ctx.onBehalfOf(onBehalfOf), () -> {
            audit.register(AUDIT_DATA, action, memberId, null);
            return null;
        });
    }

    private String capacity(UUID person, UUID memberId) {
        if (person.equals(memberId)) {
            return Signatures.HOLDER;
        }
        return reads.adult(reads.personOrError(memberId).birthDate()) ? Signatures.ON_BEHALF : Signatures.GUARDIAN;
    }

    private Form activeForm() {
        return new Form(db.jdbc().sql("select id, label, kind from health_form_field where removed_at is null order by position")
                .query((rs, n) -> new Field(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3))).list());
    }

    private Map<UUID, String> activeKinds() {
        Map<UUID, String> r = new LinkedHashMap<>();
        activeForm().fields().forEach(f -> r.put(f.id(), f.kind()));
        return r;
    }

    // --- views ---

    private Version version(VersionRow v) {
        return new Version(content(v), v.reviewedAt(), v.outcome(), data.name(v.reviewerPersonId()).orElse(null));
    }

    private Change familyChange(RequestRow q) {
        Content submitted = submitted(q);
        Content result = result(q);
        List<String> changes = result == null ? null : HealthContentRules.changes(json, submitted, result);
        return new Change(q.id(), q.status(), q.memberId(), null, null, null, q.submittedAt(), null, q.capacity(), submitted,
                null, changes, result, message(q), q.resolvedAt(), null, false);
    }

    private Change kraalChange(UUID account, RequestRow q) {
        Content submitted;
        Content current;
        Content result;
        String message;
        try {
            submitted = submitted(q);
            result = result(q);
            message = message(q);
        } catch (UnreadableData e) {
            throw new BusinessError("health-record-unreadable", 410);
        }
        // An approved version that can no longer be read does not block reviewing a new submission.
        current = readable(new boolean[1], () -> currentVersion(q.memberId()).filter(v -> !v.changeRequestId().equals(q.id()))
                .map(this::content).orElse(null));
        Reads.Person p = reads.personOrError(q.memberId());
        boolean canResolve = SUBMITTED.equals(q.status())
                && access.can(account, Relations.REVIEW_AS_SECTION_COORDINATOR, q.memberId());
        return new Change(q.id(), q.status(), q.memberId(), p.name(), p.surnames(), reads.section(q.memberId()).orElse(null),
                q.submittedAt(), data.name(q.submitterPersonId()).orElse(null), q.capacity(), submitted, current,
                current == null ? List.of() : HealthContentRules.changes(json, current, submitted), result, message,
                q.resolvedAt(), data.name(q.resolverPersonId()).orElse(null), canResolve);
    }
}
