package app.mikraal.groups.internal;

import app.mikraal.groups.api.DocumentReview;
import app.mikraal.groups.api.Signatures;
import app.mikraal.platform.db.ModuleDb;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Package 06. Reads and inserts of texts and signatures, always inside a transaction with the group set (RLS). Texts
 * and signatures are only ever inserted: the database refuses any change.
 */
class SignatureData {

    /** The last published version of a type's text and the lowest version that still counts. */
    record Head(UUID typeId, UUID textId, int version, int minVersion) {
    }

    record TextRow(UUID id, UUID typeId, int version, boolean requiresNewSignature, Instant publishedAt) {
    }

    record WordingRow(String language, String wording, String body, String sha256) {
    }

    record SignatureRow(UUID id, UUID memberId, UUID typeId, UUID roundId, UUID textId, int textVersion, String language,
                        String wording, String sha256, String answer, UUID accountId, UUID signerPersonId, String capacity,
                        Boolean authorizationConfirmed, String rightHeld, Instant signedAt, String appVersion, String method,
                        UUID replaces) {
    }

    static final String SIGNATURE_SELECT = """
            select id, member_id, document_type_id, round_id, text_id, text_version, language, wording, sha256, answer,
                   account_id, signer_person_id, capacity, authorization_confirmed, right_held, signed_at, app_version,
                   method, replaces from signature\s""";

    private final ModuleDb db;
    private final Reads reads;

    SignatureData(ModuleDb db, Reads reads) {
        this.db = db;
        this.reads = reads;
    }

    static String sha256(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    // --- texts ---

    Map<UUID, Head> heads() {
        Map<UUID, Head> r = new HashMap<>();
        db.jdbc().sql("""
                select document_type_id, (array_agg(id order by version desc))[1], max(version),
                       coalesce(max(version) filter (where requires_new_signature), 1)
                from document_text group by document_type_id""")
                .query((rs, n) -> new Head(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getInt(3), rs.getInt(4)))
                .list().forEach(h -> r.put(h.typeId(), h));
        return r;
    }

    Optional<Head> head(UUID typeId) {
        return Optional.ofNullable(heads().get(typeId));
    }

    Optional<TextRow> text(UUID id) {
        return db.jdbc().sql("select id, document_type_id, version, requires_new_signature, published_at from document_text where id = ?")
                .param(id).query(SignatureData::text).optional();
    }

    List<TextRow> texts(UUID typeId) {
        return db.jdbc().sql("""
                select id, document_type_id, version, requires_new_signature, published_at from document_text
                where document_type_id = ? order by version desc""")
                .param(typeId).query(SignatureData::text).list();
    }

    List<WordingRow> wordings(UUID textId) {
        return db.jdbc().sql("select language, wording, body, sha256 from document_text_wording where text_id = ? order by language, wording")
                .param(textId)
                .query((rs, n) -> new WordingRow(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4))).list();
    }

    Optional<WordingRow> wording(UUID textId, String language, String wording) {
        return db.jdbc().sql("select language, wording, body, sha256 from document_text_wording where text_id = ? and language = ? and wording = ?")
                .params(textId, language, wording)
                .query((rs, n) -> new WordingRow(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4))).optional();
    }

    /** The wordings of a version grouped by language, Spanish first, for the kraal. */
    List<DocumentReview.Wordings> grouped(UUID textId) {
        Map<String, Map<String, String>> by = new LinkedHashMap<>();
        for (String l : List.of("es-ES", "ca-ES", "ca-ES-valencia", "eu-ES")) {
            by.put(l, new HashMap<>());
        }
        wordings(textId).forEach(w -> by.get(w.language()).put(w.wording(), w.body()));
        List<DocumentReview.Wordings> r = new ArrayList<>();
        by.forEach((l, m) -> {
            if (!m.isEmpty()) {
                r.add(new DocumentReview.Wordings(l, m.get(Signatures.GUARDIAN), m.get(Signatures.ADULT), m.get(Signatures.ON_BEHALF)));
            }
        });
        return r;
    }

    void insertText(UUID id, UUID typeId, int version, boolean requiresNewSignature, UUID account, List<DocumentReview.Wordings> texts) {
        Timestamp now = reads.now();
        db.jdbc().sql("""
                insert into document_text (id, tenant_id, document_type_id, version, requires_new_signature, published_at, published_by)
                values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?)""")
                .params(id, typeId, version, requiresNewSignature, now, account).update();
        for (DocumentReview.Wordings w : texts) {
            insertWording(id, w.language(), Signatures.GUARDIAN, w.guardian());
            insertWording(id, w.language(), Signatures.ADULT, w.adult());
            insertWording(id, w.language(), Signatures.ON_BEHALF, w.onBehalf());
        }
    }

    private void insertWording(UUID textId, String language, String wording, String body) {
        if (body == null) {
            return;
        }
        db.jdbc().sql("""
                insert into document_text_wording (tenant_id, text_id, language, wording, body, sha256)
                values (nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?)""")
                .params(textId, language, wording, body, sha256(body)).update();
    }

    // --- signatures ---

    Optional<SignatureRow> signature(UUID id) {
        return db.jdbc().sql(SIGNATURE_SELECT + "where id = ?").param(id).query(SignatureData::signature).optional();
    }

    /** Every signature of these members, most recent first. */
    List<SignatureRow> signatures(Collection<UUID> members) {
        if (members.isEmpty()) {
            return List.of();
        }
        return db.jdbc().sql(SIGNATURE_SELECT + "where member_id = any(?) order by signed_at desc, id desc")
                .param(members.toArray(UUID[]::new)).query(SignatureData::signature).list();
    }

    List<SignatureRow> signatures(UUID member, UUID type) {
        return db.jdbc().sql(SIGNATURE_SELECT + "where member_id = ? and document_type_id = ? order by signed_at desc, id desc")
                .params(member, type).query(SignatureData::signature).list();
    }

    void insert(SignatureRow s) {
        db.jdbc().sql("""
                insert into signature (id, tenant_id, member_id, document_type_id, round_id, text_id, text_version, language,
                  wording, sha256, answer, account_id, signer_person_id, capacity, authorization_confirmed, right_held,
                  signed_at, app_version, method, replaces)
                values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                .params(s.id(), s.memberId(), s.typeId(), s.roundId(), s.textId(), s.textVersion(), s.language(), s.wording(),
                        s.sha256(), s.answer(), s.accountId(), s.signerPersonId(), s.capacity(), s.authorizationConfirmed(),
                        s.rightHeld(), Timestamp.from(s.signedAt()), s.appVersion(), s.method(), s.replaces())
                .update();
    }

    /**
     * The signature that counts for a member and type: the last one in the round (any round for a permanent type),
     * if its version is not older than the last one that asked to sign again.
     */
    static Optional<SignatureRow> counting(List<SignatureRow> newestFirst, String validity, UUID round, Head head) {
        return latestInRound(newestFirst, validity, round).filter(s -> head == null || s.textVersion() >= head.minVersion());
    }

    static Optional<SignatureRow> latestInRound(List<SignatureRow> newestFirst, String validity, UUID round) {
        return newestFirst.stream().filter(s -> "permanent".equals(validity) || s.roundId().equals(round)).findFirst();
    }

    String roundName(UUID round) {
        return db.jdbc().sql("select name from round where id = ?").param(round).query(String.class).optional().orElse(null);
    }

    Signatures.Signature view(SignatureRow s, UUID viewer) {
        if (s == null) {
            return null;
        }
        Optional<Reads.Person> signer = reads.person(s.signerPersonId());
        return new Signatures.Signature(s.id(), s.memberId(), s.typeId(), s.roundId(), roundName(s.roundId()), s.textVersion(),
                s.language(), s.wording(), s.answer(), s.capacity(), s.signerPersonId(), signer.map(Reads.Person::name).orElse(null),
                signer.map(Reads.Person::surnames).orElse(null), s.accountId().equals(viewer), s.authorizationConfirmed(),
                s.signedAt());
    }

    // --- mapping ---

    static TextRow text(ResultSet rs, int n) throws SQLException {
        return new TextRow(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getInt(3), rs.getBoolean(4),
                rs.getTimestamp(5).toInstant());
    }

    static SignatureRow signature(ResultSet rs, int n) throws SQLException {
        return new SignatureRow(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                rs.getObject(4, UUID.class), rs.getObject(5, UUID.class), rs.getInt(6), rs.getString(7), rs.getString(8),
                rs.getString(9), rs.getString(10), rs.getObject(11, UUID.class), rs.getObject(12, UUID.class), rs.getString(13),
                (Boolean) rs.getObject(14), rs.getString(15), rs.getTimestamp(16).toInstant(), rs.getString(17), rs.getString(18),
                rs.getObject(19, UUID.class));
    }
}
