package app.mikraal.groups.internal;

import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.DocumentReview;
import app.mikraal.groups.api.Documents;
import app.mikraal.groups.api.Families;
import app.mikraal.platform.db.ModuleDb;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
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

/**
 * Package 05. Reads of documents, always inside a transaction with the group set (RLS). Loads in bulk, so the
 * roster can count pending documents without a query per member.
 */
class DocumentData {

    /** Current membership as a member: the round and section a document belongs to. */
    record Membership(UUID memberId, UUID sectionId, UUID roundId) {
    }

    record VersionRow(UUID id, UUID memberId, UUID typeId, UUID roundId, UUID changeRequestId, String category,
                      String reviewer, String validity, List<UUID> fileIds, LocalDate expiresOn, Instant from) {
        DocumentStates.Version state() {
            return new DocumentStates.Version(validity, roundId, expiresOn);
        }
    }

    record RequestRow(UUID id, UUID memberId, UUID typeId, UUID roundId, String status, String category, String reviewer,
                      String validity, UUID accountId, UUID onBehalfOf, List<UUID> submittedFileIds,
                      LocalDate submittedExpiresOn, List<UUID> resultFileIds, LocalDate resultExpiresOn,
                      String familyMessage, Instant submittedAt, Instant resolvedAt, UUID resolvedBy, long version) {
    }

    /**
     * Everything needed to compute a member's documents. {@code signature}: for read-and-sign types (package 06), the
     * signature that counts in the round.
     */
    record Item(Documents.TypeInfo type, String status, boolean requested, boolean counts, VersionRow current,
                RequestRow open, RequestRow last, SignatureData.SignatureRow signature) {
        boolean anything() {
            return current != null || open != null || last != null || signature != null;
        }

        /**
         * What the family has to do with it now, as the relation that whoever does it needs (sign or deliver); empty if
         * nothing, also while the group reviews what was delivered. The home and the list of children both decide here.
         */
        Optional<String> familyTurn() {
            if (READ_AND_SIGN.equals(type.documentClass())) {
                return counts && signature == null ? Optional.of(Relations.CAN_SIGN) : Optional.empty();
            }
            return open == null && DocumentStates.actionNeeded(status, counts) ? Optional.of(Relations.CAN_SUBMIT_DOCUMENTS)
                    : Optional.empty();
        }

        /** Missing, expired or about to, and with nothing in review: asking the family for it makes sense. */
        boolean needed() {
            return open == null && (DocumentStates.actionNeeded(status, true) || Documents.EXPIRING_SOON.equals(status));
        }
    }

    static final String READ_AND_SIGN = "read-and-sign";

    static final String TYPE_SELECT = """
            select id, key, name, explanation, document_class, category, section_ids, reviewer, requires_signature,
                   validity, mandatory, archived_at is not null, version, answer_kind,
                   (select max(t.version) from document_text t where t.document_type_id = document_type.id)
            from document_type\s""";

    static final String REQUEST_SELECT = """
            select id, member_id, document_type_id, round_id, status, category, reviewer, validity, account_id,
                   on_behalf_of, submitted_file_ids, submitted_expires_on, result_file_ids, result_expires_on,
                   family_message, submitted_at, resolved_at, resolved_by, version from change_request\s""";

    static final String VERSION_SELECT = """
            select id, member_id, document_type_id, round_id, change_request_id, category, reviewer, validity, file_ids,
                   expires_on, valid_from from document_version\s""";

    private final ModuleDb db;
    private final Reads reads;
    private final SignatureData signatures;

    DocumentData(ModuleDb db, Reads reads, SignatureData signatures) {
        this.db = db;
        this.reads = reads;
        this.signatures = signatures;
    }

    // --- memberships and types ---

    Optional<Membership> membership(UUID member) {
        return memberships(List.of(member)).stream().findFirst();
    }

    List<Membership> memberships(Collection<UUID> members) {
        if (members.isEmpty()) {
            return List.of();
        }
        Timestamp now = reads.now();
        return db.jdbc().sql("""
                select distinct on (pe.person_id) pe.person_id, pe.section_id, pe.round_id
                from membership pe join person p on p.id = pe.person_id
                where pe.person_id = any(?) and pe.role = 'member' and pe.valid_from <= ? and (pe.valid_to is null or pe.valid_to > ?)
                  and p.deleted_at is null
                order by pe.person_id, pe.valid_from desc""")
                .params(members.toArray(UUID[]::new), now, now)
                .query((rs, n) -> new Membership(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class)))
                .list();
    }

    List<Documents.TypeInfo> types(boolean withArchived) {
        return db.jdbc().sql(TYPE_SELECT + "where purpose = 'document' " + (withArchived ? "" : "and archived_at is null ") + "order by name, id")
                .query(DocumentData::type).list();
    }

    Optional<Documents.TypeInfo> type(UUID id) {
        return db.jdbc().sql(TYPE_SELECT + "where id = ? and purpose = 'document'").param(id).query(DocumentData::type).optional();
    }

    /** Package 12: the authorization of an activity, which is not one of the group's documents. */
    Optional<Documents.TypeInfo> authorization(UUID activityId) {
        return db.jdbc().sql(TYPE_SELECT + "where id = ? and purpose = 'activity-authorization'").param(activityId)
                .query(DocumentData::type).optional();
    }

    static boolean applies(Documents.TypeInfo t, UUID sectionId) {
        return t.sectionIds() == null || t.sectionIds().contains(sectionId);
    }

    boolean requested(UUID member, UUID type, UUID round) {
        return db.jdbc().sql("select exists (select 1 from document_request where member_id = ? and document_type_id = ? and round_id = ?)")
                .params(member, type, round).query(Boolean.class).single();
    }

    // --- requests, versions and files ---

    Optional<RequestRow> request(UUID id) {
        return db.jdbc().sql(REQUEST_SELECT + "where id = ?").param(id).query(DocumentData::request).optional();
    }

    /** Locks the row until the end of the transaction: two people resolving at once are served in turn. */
    Optional<RequestRow> requestForUpdate(UUID id) {
        return db.jdbc().sql(REQUEST_SELECT + "where id = ? for update").param(id).query(DocumentData::request).optional();
    }

    List<RequestRow> requests(String where, Object... params) {
        return db.jdbc().sql(REQUEST_SELECT + where).params(params).query(DocumentData::request).list();
    }

    Optional<RequestRow> openRequest(UUID member, UUID type) {
        return requests("where member_id = ? and document_type_id = ? and status = 'submitted'", member, type).stream().findFirst();
    }

    Optional<VersionRow> currentVersion(UUID member, UUID type) {
        return db.jdbc().sql(VERSION_SELECT + "where member_id = ? and document_type_id = ? and valid_to is null")
                .params(member, type).query(DocumentData::version).optional();
    }

    /** Stored files, by id. Files not yet checked are not visible. */
    Map<UUID, Documents.FileInfo> files(Collection<UUID> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        Map<UUID, Documents.FileInfo> r = new HashMap<>();
        db.jdbc().sql("select id, name, mime_type, size from document_file where id = any(?) and status = 'stored'")
                .param(ids.toArray(UUID[]::new))
                .query((rs, n) -> new Documents.FileInfo(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getLong(4)))
                .list().forEach(f -> r.put(f.id(), f));
        return r;
    }

    Documents.Content content(List<UUID> ids, LocalDate expiresOn) {
        if (ids == null) {
            return null;
        }
        Map<UUID, Documents.FileInfo> f = files(ids);
        return new Documents.Content(ids.stream().map(f::get).filter(java.util.Objects::nonNull).toList(), expiresOn);
    }

    Documents.Request view(RequestRow r, boolean withSubmitter) {
        if (r == null) {
            return null;
        }
        return new Documents.Request(r.id(), r.memberId(), r.typeId(), r.status(), r.submittedAt(),
                content(r.submittedFileIds(), r.submittedExpiresOn()), content(r.resultFileIds(), r.resultExpiresOn()),
                r.familyMessage(), r.resolvedAt(), withSubmitter ? r.resolvedBy() : null,
                withSubmitter ? r.onBehalfOf() : null);
    }

    Documents.CurrentVersion view(VersionRow v, RequestRow from) {
        if (v == null) {
            return null;
        }
        String outcome = from != null && ChangeRequestStateMachine.ADJUSTED.equals(from.status()) ? "adjusted" : "approved";
        return new Documents.CurrentVersion(v.id(), content(v.fileIds(), v.expiresOn()), v.from(), outcome);
    }

    /** Name and surnames of a person of the group (who sent a request). */
    Optional<DocumentReview.PersonName> name(UUID person) {
        return person == null ? Optional.empty() : reads.person(person).map(p -> new DocumentReview.PersonName(p.name(), p.surnames()));
    }

    // --- computing documents ---

    /** Documents of each member, by member, with the types that apply to them, in list order. */
    Map<UUID, List<Item>> items(Collection<Membership> members) {
        return items(members, false);
    }

    /** Those members who do not need each type, by type, also of the types that do not apply to them yet. */
    Map<UUID, Set<UUID>> settled(Collection<Membership> members) {
        Map<UUID, Set<UUID>> r = new HashMap<>();
        items(members, true).forEach((member, items) -> items.stream().filter(i -> !i.needed())
                .forEach(i -> r.computeIfAbsent(i.type().id(), k -> new HashSet<>()).add(member)));
        return r;
    }

    private Map<UUID, List<Item>> items(Collection<Membership> members, boolean everyType) {
        Map<UUID, List<Item>> r = new LinkedHashMap<>();
        if (members.isEmpty()) {
            return r;
        }
        UUID[] ids = members.stream().map(Membership::memberId).toArray(UUID[]::new);
        List<Documents.TypeInfo> types = types(false);
        Map<String, VersionRow> current = new HashMap<>();
        db.jdbc().sql(VERSION_SELECT + "where member_id = any(?) and valid_to is null").param(ids)
                .query(DocumentData::version).list().forEach(v -> current.put(key(v.memberId(), v.typeId()), v));
        Map<String, RequestRow> open = new HashMap<>();
        Map<String, RequestRow> last = new HashMap<>();
        db.jdbc().sql(REQUEST_SELECT.replace("select id,", "select distinct on (member_id, document_type_id) id,")
                        + "where member_id = any(?) order by member_id, document_type_id, submitted_at desc, id desc")
                .param(ids).query(DocumentData::request).list().forEach(q -> last.put(key(q.memberId(), q.typeId()), q));
        last.values().stream().filter(q -> ChangeRequestStateMachine.SUBMITTED.equals(q.status()))
                .forEach(q -> open.put(key(q.memberId(), q.typeId()), q));
        Set<String> requested = new HashSet<>();
        db.jdbc().sql("select member_id, document_type_id, round_id from document_request where member_id = any(?)").param(ids)
                .query((rs, n) -> rs.getObject(1, UUID.class) + "/" + rs.getObject(2, UUID.class) + "/" + rs.getObject(3, UUID.class))
                .list().forEach(requested::add);
        Map<UUID, SignatureData.Head> heads = signatures.heads();
        Map<String, List<SignatureData.SignatureRow>> signed = new HashMap<>();
        signatures.signatures(List.of(ids)).forEach(x -> signed.computeIfAbsent(key(x.memberId(), x.typeId()), k -> new ArrayList<>()).add(x));
        LocalDate today = reads.today();
        for (Membership m : members) {
            List<Item> list = new ArrayList<>();
            for (Documents.TypeInfo t : types) {
                String k = key(m.memberId(), t.id());
                boolean req = requested.contains(m.memberId() + "/" + t.id() + "/" + m.roundId());
                if (!everyType && !applies(t, m.sectionId()) && !req) {
                    continue;
                }
                if (READ_AND_SIGN.equals(t.documentClass())) {
                    // Package 06: without a published text it does not exist for families; signed (also "no") is up to date.
                    SignatureData.Head head = heads.get(t.id());
                    if (head == null) {
                        continue;
                    }
                    SignatureData.SignatureRow sig = SignatureData.counting(signed.getOrDefault(k, List.of()), t.validity(),
                            m.roundId(), head).orElse(null);
                    list.add(new Item(t, sig == null ? Documents.MISSING : Documents.UP_TO_DATE, req, t.mandatory() || req,
                            null, null, null, sig));
                    continue;
                }
                VersionRow v = current.get(k);
                RequestRow o = open.get(k);
                String status = DocumentStates.status(v == null ? null : v.state(), m.roundId(), o != null, today);
                boolean counts = t.mandatory() || req;
                list.add(new Item(t, status, req, counts, DocumentStates.counts(v == null ? null : v.state(), m.roundId()) ? v : null,
                        o, last.get(k), null));
            }
            list.sort(Comparator.<Item>comparingInt(i -> DocumentStates.rank(i.status(), i.counts(), i.anything()))
                    .thenComparing(i -> i.type().name()).thenComparing(i -> i.type().id()));
            r.put(m.memberId(), list);
        }
        return r;
    }

    List<Item> items(Membership m) {
        return items(List.of(m)).getOrDefault(m.memberId(), List.of());
    }

    static int upToDate(List<Item> items) {
        return (int) items.stream().filter(i -> i.counts() && DocumentStates.upToDate(i.status())).count();
    }

    static int total(List<Item> items) {
        return (int) items.stream().filter(Item::counts).count();
    }

    /** Mandatory or requested documents not up to date (missing, expired or under review). */
    static int pending(List<Item> items) {
        return total(items) - upToDate(items);
    }

    /** {@code viewer}: the account looking, to say whether it signed. */
    Documents.Document document(Item i, UUID viewer) {
        RequestRow from = i.current() == null ? null : request(i.current().changeRequestId()).orElse(null);
        RequestRow rejected = i.last() != null && ChangeRequestStateMachine.REJECTED.equals(i.last().status()) ? i.last() : null;
        return new Documents.Document(i.type(), i.status(), DocumentStates.actionNeeded(i.status(), i.counts()), i.requested(),
                i.counts(), view(i.current(), from), view(i.open(), false), view(rejected, false),
                signatures.view(i.signature(), viewer));
    }

    /** Package 06. Consents answered "no" that count in the round: whoever takes the photos needs to know. */
    static List<app.mikraal.groups.api.Roster.RefusedConsent> refusedConsents(List<Item> items) {
        return items.stream().filter(i -> i.signature() != null && app.mikraal.groups.api.Signatures.NO.equals(i.signature().answer()))
                .map(i -> new app.mikraal.groups.api.Roster.RefusedConsent(i.type().id(), i.type().name())).toList();
    }

    /** Who in the kraal can open a document of this type: its reviewer and the group coordination. */
    static List<String> visibleTo(String reviewer) {
        return List.of("section_coordinator", "secretary", "group_coordinator").stream()
                .filter(r -> r.equals(reviewer) || r.equals("group_coordinator")).toList();
    }

    Families.Section section(UUID sectionId) {
        return db.jdbc().sql("select id, name, type from section where id = ?").param(sectionId)
                .query((rs, n) -> new Families.Section(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)))
                .optional().orElse(null);
    }

    // --- mapping ---

    static String key(UUID member, UUID type) {
        return member + "/" + type;
    }

    static Documents.TypeInfo type(ResultSet rs, int n) throws SQLException {
        return new Documents.TypeInfo(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getString(4),
                rs.getString(5), rs.getString(6), uuids(rs.getArray(7)), rs.getString(8), rs.getBoolean(9), rs.getString(10),
                rs.getBoolean(11), rs.getBoolean(12), rs.getLong(13), rs.getString(14), (Integer) rs.getObject(15));
    }

    static RequestRow request(ResultSet rs, int n) throws SQLException {
        return new RequestRow(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                rs.getObject(4, UUID.class), rs.getString(5), rs.getString(6), rs.getString(7), rs.getString(8),
                rs.getObject(9, UUID.class), rs.getObject(10, UUID.class), uuids(rs.getArray(11)),
                rs.getObject(12, LocalDate.class), uuids(rs.getArray(13)), rs.getObject(14, LocalDate.class), rs.getString(15),
                instant(rs.getTimestamp(16)), instant(rs.getTimestamp(17)), rs.getObject(18, UUID.class), rs.getLong(19));
    }

    static VersionRow version(ResultSet rs, int n) throws SQLException {
        return new VersionRow(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                rs.getObject(4, UUID.class), rs.getObject(5, UUID.class), rs.getString(6), rs.getString(7), rs.getString(8),
                uuids(rs.getArray(9)), rs.getObject(10, LocalDate.class), instant(rs.getTimestamp(11)));
    }

    static List<UUID> uuids(Array a) throws SQLException {
        if (a == null) {
            return null;
        }
        return Arrays.asList((UUID[]) a.getArray());
    }

    static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
