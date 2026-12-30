package app.mikraal.treasury.internal;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.treasury.api.PaymentManagement;
import app.mikraal.treasury.api.Payments;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Package 13. Reads of the payments and what hangs from them, always inside a transaction with the group set (RLS). */
class PaymentData {

    /**
     * @param overReason what it was for ended while its proof waited, and why
     * @param sentAt     when the proof that waits was sent, or null
     */
    record Row(UUID id, UUID memberId, UUID roundId, String kind, UUID feeId, Payments.Instalment instalment, UUID signupId, UUID activityId,
               String title, int baseCents, int discountCents, int amountCents, boolean adjusted, String adjustmentReason, LocalDate dueDate,
               String reference, String status, Integer verifiedCents, Instant paidAt, String overReason, Instant createdAt, Instant sentAt) {
        boolean toPay() {
            return PaymentStateMachine.toPay(status);
        }

        boolean overdue(LocalDate today) {
            return toPay() && dueDate.isBefore(today);
        }
    }

    record ProofRow(UUID id, UUID paymentId, UUID account, UUID person, String status, String declaredMime, String mimeType, String name, Instant sentAt,
                    Instant reviewedAt, String familyMessage) {
    }

    record StepRow(String from, String to, String actor, String reason, Instant at) {
    }

    private static final String FROM = """
            from payment p left join lateral (select count(*)::int as parts from fee_instalment i where i.fee_id = p.fee_id) f on p.fee_id is not null
            left join proof s on s.payment_id = p.id and s.status = 'sent' left join refund r on r.payment_id = p.id\s""";
    private static final String FIELDS = """
            select p.id, p.member_id, p.round_id, p.kind, p.fee_id, p.fee_position, f.parts, p.source_id, p.activity_id, p.title, p.base_cents,
              p.discount_cents, p.amount_cents, p.adjusted, p.adjustment_reason, p.due_date, p.reference, p.status, p.verified_cents, p.paid_at,
              p.over_reason, p.created_at, s.sent_at\s""" + FROM;

    private final ModuleDb db;

    PaymentData(ModuleDb db) {
        this.db = db;
    }

    Optional<Row> find(UUID id) {
        return db.jdbc().sql(FIELDS + "where p.id = ?").param(id).query(PaymentData::row).optional();
    }

    /** With its row locked, and read once it is. */
    Optional<Row> lock(UUID id) {
        db.jdbc().sql("select id from payment where id = ? for update").param(id).query(UUID.class).optional();
        return find(id);
    }

    /** The last one first. There is more than one only if its activity became free and stopped being so. */
    List<Row> ofSignup(UUID signup) {
        return locked("source_id = ?", signup).stream().sorted(Comparator.comparing(Row::createdAt).reversed()).toList();
    }

    List<Row> ofActivity(UUID activity) {
        return locked("activity_id = ?", activity);
    }

    /** What a member still has to pay or has in review, whatever it is for. */
    List<Row> unpaidOf(UUID member) {
        return locked("member_id = ? and status in ('pending', 'rejected', 'in-review')", member);
    }

    List<Row> ofFee(UUID fee) {
        return locked("fee_id = ?", fee);
    }

    private List<Row> locked(String which, UUID id) {
        List<UUID> ids = db.jdbc().sql("select id from payment where " + which + " order by id for update").param(id).query(UUID.class).list();
        return db.jdbc().sql(FIELDS + "where p.id = any(?) order by p.id").param(ids.toArray(UUID[]::new)).query(PaymentData::row).list();
    }

    /** For their family: not the cancelled ones, which never asked for anything in the end. */
    List<Row> ofMembers(Collection<UUID> members) {
        return db.jdbc().sql(FIELDS + "where p.member_id = any(?) and p.status <> 'cancelled' order by p.due_date, p.id")
                .param(members.toArray(UUID[]::new)).query(PaymentData::row).list();
    }

    /** One more than asked, to know whether there are more. */
    List<Row> search(String status, UUID member, String text, Collection<UUID> named, UUID before, LocalDate today, int limit) {
        List<Object> params = new ArrayList<>();
        StringBuilder where = new StringBuilder("where true ");
        String key = "p.due_date::timestamptz";
        boolean latestFirst = false;
        if (PaymentManagement.OVERDUE.equals(status)) {
            where.append("and p.status in ('pending', 'rejected') and p.due_date < ? ");
            params.add(today);
        } else if (PaymentManagement.REFUND_DUE.equals(status)) {
            where.append("and r.payment_id is not null and r.outcome is null ");
            key = "r.due_since";
        } else if (status != null) {
            where.append("and p.status = ? ");
            params.add(status);
            latestFirst = Payments.PAID.equals(status);
            key = latestFirst ? "p.paid_at" : Payments.IN_REVIEW.equals(status) ? "s.sent_at" : key;
        }
        if (member != null) {
            where.append("and p.member_id = ? ");
            params.add(member);
        }
        if (text != null) {
            where.append("and (p.member_id = any(?) or strpos(lower(p.title), lower(?)) > 0 or strpos(replace(p.reference, '-', ''), nullif(upper(replace(?, '-', '')), '')) > 0) ");
            params.add(named.toArray(UUID[]::new));
            params.add(text);
            params.add(text);
        }
        if (before != null) {
            where.append("and (").append(key).append(", p.id) ").append(latestFirst ? "<" : ">").append(" (select ").append(key).append(", p.id ")
                    .append(FROM).append("where p.id = ?) ");
            params.add(before);
        }
        String order = latestFirst ? " desc" : "";
        params.add(limit);
        return db.jdbc().sql(FIELDS + where + "order by " + key + order + ", p.id" + order + " limit ?").params(params).query(PaymentData::row).list();
    }

    Map<UUID, PaymentManagement.Refund> refunds(Collection<UUID> payments) {
        Map<UUID, PaymentManagement.Refund> r = new HashMap<>();
        db.jdbc().sql("select payment_id, reason, due_since, outcome, settled_at from refund where payment_id = any(?)")
                .param(payments.toArray(UUID[]::new))
                .query((rs, n) -> r.put(rs.getObject(1, UUID.class), new PaymentManagement.Refund(rs.getString(2),
                        rs.getTimestamp(3).toInstant(), rs.getString(4), instant(rs, "settled_at")))).list();
        return r;
    }

    /** Those that reached the treasury, newest first. */
    List<ProofRow> proofs(UUID payment) {
        return db.jdbc().sql(PROOF + "where payment_id = ? and sent_at is not null order by sent_at desc, id desc").param(payment)
                .query(PaymentData::proof).list();
    }

    Optional<ProofRow> proof(UUID id) {
        return db.jdbc().sql(PROOF + "where id = ?").param(id).query(PaymentData::proof).optional();
    }

    List<StepRow> steps(UUID payment) {
        return db.jdbc().sql("select from_status, to_status, actor, reason, occurred_at from payment_transition where payment_id = ? order by occurred_at, id")
                .param(payment).query((rs, n) -> new StepRow(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
                        rs.getTimestamp(5).toInstant())).list();
    }

    private static final String PROOF = """
            select id, payment_id, account_id, person_id, status, declared_mime, mime_type, name, sent_at, reviewed_at, family_message from proof\s""";

    private static ProofRow proof(ResultSet rs, int n) throws SQLException {
        return new ProofRow(rs.getObject("id", UUID.class), rs.getObject("payment_id", UUID.class), rs.getObject("account_id", UUID.class),
                rs.getObject("person_id", UUID.class), rs.getString("status"), rs.getString("declared_mime"), rs.getString("mime_type"), rs.getString("name"), instant(rs, "sent_at"),
                instant(rs, "reviewed_at"), rs.getString("family_message"));
    }

    private static Row row(ResultSet rs, int n) throws SQLException {
        int parts = rs.getInt("parts");
        return new Row(rs.getObject("id", UUID.class), rs.getObject("member_id", UUID.class), rs.getObject("round_id", UUID.class),
                rs.getString("kind"), rs.getObject("fee_id", UUID.class),
                parts > 1 ? new Payments.Instalment(rs.getInt("fee_position"), parts) : null, rs.getObject("source_id", UUID.class),
                rs.getObject("activity_id", UUID.class), rs.getString("title"), rs.getInt("base_cents"), rs.getInt("discount_cents"),
                rs.getInt("amount_cents"), rs.getBoolean("adjusted"), rs.getString("adjustment_reason"), rs.getObject("due_date", LocalDate.class),
                rs.getString("reference"), rs.getString("status"), (Integer) rs.getObject("verified_cents"), instant(rs, "paid_at"),
                rs.getString("over_reason"), rs.getTimestamp("created_at").toInstant(), instant(rs, "sent_at"));
    }

    static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toInstant();
    }
}
