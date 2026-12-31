package app.mikraal.treasury.internal;

import app.mikraal.groups.api.BillableMembers;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.Ledger;
import app.mikraal.treasury.api.PaymentControl;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Package 17. What came in and what was spent, by round. */
class LedgerJdbc implements Ledger {

    private static final int MAX_CONCEPT = 100;
    private static final int MAX_CENTS = 10_000_000;

    private final ModuleDb db;
    private final Sources sources;
    private final TreasuryAccess access;
    private final BillableMembers groups;
    private final Clock clock;

    LedgerJdbc(ModuleDb db, Sources sources, TreasuryAccess access, BillableMembers groups, Clock clock) {
        this.db = db;
        this.sources = sources;
        this.access = access;
        this.groups = groups;
        this.clock = clock;
    }

    private record Raw(UUID id, String kind, String concept, int amountCents, LocalDate date, UUID sourceId, Instant recordedAt,
                       Instant voidedAt, String voidReason) {
        boolean counts(String which) {
            return voidedAt == null && kind.equals(which);
        }

        Movement in(Map<UUID, PaymentControl.Source> known) {
            return new Movement(id, kind, concept, amountCents, date, sourceId == null ? null : known.get(sourceId), recordedAt, voidedAt, voidReason);
        }
    }

    /** What the families paid of a source in a round. Its id is null for what is asked of one family. */
    private record Paid(UUID sourceId, int payments, long paidCents, long refundedCents) {
    }

    @Override
    public View view(UUID roundId) {
        access.manage();
        List<Round> rounds = rounds();
        Round round = (roundId == null ? Optional.<Round>empty() : rounds.stream().filter(r -> r.id().equals(roundId)).findFirst())
                .or(() -> roundId == null ? groups.openRound().map(r -> new Round(r.id(), r.name())).or(() -> rounds.stream().findFirst()) : Optional.empty())
                .orElseThrow(() -> roundId == null ? PaymentManagementJdbc.noOpenRound() : TreasuryAccess.notFound());
        return db.tx().readOnly(() -> {
            Map<UUID, PaymentControl.Source> known = known();
            List<Raw> movements = db.jdbc().sql(MOVEMENTS + "where round_id = ? order by occurred_on desc, recorded_at desc, id desc").param(round.id())
                    .query(LedgerJdbc::raw).list();
            List<SourceTotal> totals = totals(paid(round.id()), movements, known);
            return new View(round, rounds, totals.stream().mapToLong(SourceTotal::paidCents).sum(), sum(movements, INCOME), sum(movements, EXPENSE),
                    totals.stream().mapToLong(SourceTotal::refundedCents).sum(), totals, movements.stream().map(m -> m.in(known)).toList());
        });
    }

    /** Those with something and the open one, newest first. */
    private List<Round> rounds() {
        Set<UUID> ids = db.tx().readOnly(() -> db.jdbc().sql("select round_id from payment union select round_id from movement").query(UUID.class).set());
        Map<UUID, String> names = new HashMap<>(groups.roundNames(ids));
        groups.openRound().ifPresent(r -> names.put(r.id(), r.name()));
        return names.entrySet().stream().map(e -> new Round(e.getKey(), e.getValue())).sorted(Comparator.comparing(Round::name).reversed()).toList();
    }

    private Map<UUID, PaymentControl.Source> known() {
        return sources.all().stream().collect(Collectors.toMap(PaymentControl.Source::id, Function.identity()));
    }

    private List<Paid> paid(UUID round) {
        return db.jdbc().sql("select " + Sources.ID + """
                 as source_id, count(*)::int as payments, sum(p.amount_cents) as paid_cents,
                  coalesce(sum(p.amount_cents) filter (where r.outcome = 'refunded'), 0) as refunded_cents
                from payment p left join refund r on r.payment_id = p.id where p.status = 'paid' and p.round_id = ? group by 1""")
                .param(round).query(Paid.class).list();
    }

    private static List<SourceTotal> totals(List<Paid> paid, List<Raw> movements, Map<UUID, PaymentControl.Source> known) {
        Map<UUID, Paid> of = new HashMap<>(); // Null is a key: what is asked of one family.
        paid.forEach(p -> of.put(p.sourceId(), p));
        List<Raw> about = movements.stream().filter(m -> m.sourceId() != null).toList();
        return Stream.concat(of.keySet().stream(), about.stream().map(Raw::sourceId)).distinct().map(id -> {
            Paid p = of.getOrDefault(id, new Paid(id, 0, 0, 0));
            List<Raw> its = about.stream().filter(m -> m.sourceId().equals(id)).toList();
            return new SourceTotal(id == null ? null : known.get(id), p.payments(), p.paidCents(), p.refundedCents(), sum(its, INCOME), sum(its, EXPENSE));
        }).sorted(Comparator.comparing((SourceTotal t) -> t.source() == null).thenComparing(t -> t.source() == null ? "" : t.source().title())
                .thenComparing(t -> t.source() == null ? "" : t.source().id().toString())).toList();
    }

    private static long sum(List<Raw> movements, String kind) {
        return movements.stream().filter(m -> m.counts(kind)).mapToLong(Raw::amountCents).sum();
    }

    @Override
    public Movement record(NewMovement m) {
        UUID account = access.manage();
        String concept = m.concept() == null ? "" : m.concept().strip();
        if (m.id() == null) {
            throw TreasuryAccess.invalid("id");
        }
        if (!EXPENSE.equals(m.kind()) && !INCOME.equals(m.kind())) {
            throw TreasuryAccess.invalid("kind");
        }
        if (concept.isEmpty() || concept.length() > MAX_CONCEPT || concept.chars().anyMatch(Character::isISOControl)) {
            throw TreasuryAccess.invalid("concept");
        }
        if (m.amountCents() < 1 || m.amountCents() > MAX_CENTS) {
            throw TreasuryAccess.invalid("amountCents");
        }
        PaymentControlJdbc.received(m.date(), access.today(), "date");
        UUID round = groups.openRound().orElseThrow(PaymentManagementJdbc::noOpenRound).id();
        return db.tx().inGroup(() -> {
            Map<UUID, PaymentControl.Source> known = known();
            if (m.sourceId() != null && !known.containsKey(m.sourceId())) {
                throw TreasuryAccess.invalid("sourceId");
            }
            db.jdbc().sql("""
                    insert into movement (id, tenant_id, round_id, kind, concept, amount_cents, occurred_on, source_id, recorded_by_account_id, recorded_at)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict do nothing""")
                    .params(m.id(), CurrentContext.tenantRequired(), round, m.kind(), concept, m.amountCents(), m.date(), m.sourceId(), account,
                            Timestamp.from(clock.instant())).update();
            Movement r = find(m.id()).map(x -> x.in(known)).orElseThrow(LedgerJdbc::conflict); // The id exists in another group.
            if (!(r.kind().equals(m.kind()) && r.concept().equals(concept) && r.amountCents() == m.amountCents() && r.date().equals(m.date())
                    && Objects.equals(r.source() == null ? null : r.source().id(), m.sourceId()))) {
                throw conflict();
            }
            return r;
        });
    }

    private static BusinessError conflict() {
        return new BusinessError("conflict", 409);
    }

    @Override
    public Movement voided(UUID id, String text) {
        UUID account = access.manage();
        String reason = PaymentControlJdbc.reason(text);
        return db.tx().inGroup(() -> {
            db.jdbc().sql("update movement set voided_by_account_id = ?, voided_at = ?, void_reason = ? where id = ? and voided_at is null")
                    .params(account, Timestamp.from(clock.instant()), reason, id).update();
            return find(id).orElseThrow(TreasuryAccess::notFound).in(known());
        });
    }

    private static final String MOVEMENTS = """
            select id, kind, concept, amount_cents, occurred_on, source_id, recorded_at, voided_at, void_reason from movement\s""";

    private Optional<Raw> find(UUID id) {
        return db.jdbc().sql(MOVEMENTS + "where id = ?").param(id).query(LedgerJdbc::raw).optional();
    }

    private static Raw raw(ResultSet rs, int n) throws SQLException {
        return new Raw(rs.getObject("id", UUID.class), rs.getString("kind"), rs.getString("concept"), rs.getInt("amount_cents"),
                rs.getObject("occurred_on", LocalDate.class), rs.getObject("source_id", UUID.class), rs.getTimestamp("recorded_at").toInstant(),
                PaymentData.instant(rs, "voided_at"), rs.getString("void_reason"));
    }
}
