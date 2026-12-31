package app.mikraal.treasury.internal;

import app.mikraal.groups.api.BillableMembers;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.language.Language;
import app.mikraal.treasury.api.PaymentControl;
import app.mikraal.treasury.api.PaymentManagement;
import app.mikraal.treasury.api.Payments;
import java.sql.Timestamp;
import java.text.Collator;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.i18n.LocaleContextHolder;

/** Package 17. Who has paid, and what the treasury marks as paid without a proof. */
class PaymentControlJdbc implements PaymentControl {

    static final int MAX_TEXT = 200;
    private static final int MAX_PAYMENTS = 500;
    private static final int MAX_SEARCH = 100;
    private static final Set<String> STATES = Set.of(OVERDUE, LEFT, SETTLED);
    private static final Set<String> METHODS = Set.of(Payments.TRANSFER, CASH, OTHER);

    private final ModuleDb db;
    private final PaymentData data;
    private final PaymentBook book;
    private final Sources sources;
    private final PaymentManagementJdbc payments;
    private final TreasuryAccess access;
    private final BillableMembers groups;
    private final NoticeAudiences people;
    private final BoardFile file;
    private final Audit audit;
    private final Clock clock;

    PaymentControlJdbc(ModuleDb db, PaymentData data, PaymentBook book, Sources sources, PaymentManagementJdbc payments, TreasuryAccess access,
                       BillableMembers groups, NoticeAudiences people, BoardFile file, Audit audit, Clock clock) {
        this.db = db;
        this.data = data;
        this.book = book;
        this.sources = sources;
        this.payments = payments;
        this.access = access;
        this.groups = groups;
        this.people = people;
        this.file = file;
        this.audit = audit;
        this.clock = clock;
    }

    // --- Who has paid ---

    @Override
    public Board board(Filter f) {
        access.manage();
        return read(f, access.today());
    }

    @Override
    public Payments.File file(Filter f) {
        access.manage();
        LocalDate today = access.today();
        Board b = read(f, today);
        audit.register("treasury.payment-board", "export", null, "file");
        return file.of(b, today, Language.of(LocaleContextHolder.getLocale()));
    }

    private Board read(Filter f, LocalDate today) {
        if (f.state() != null && !STATES.contains(f.state())) {
            throw TreasuryAccess.invalid("state");
        }
        String text = f.text() == null || f.text().isBlank() ? null : f.text().strip();
        if (text != null && text.length() > MAX_SEARCH) {
            throw TreasuryAccess.invalid("search");
        }
        // Without an open round, only what is left of the others.
        UUID round = groups.openRound().map(BillableMembers.Round::id).orElse(null);
        record Read(List<Source> sources, Source source, List<PaymentData.Row> rows) {
        }
        Read r = db.tx().readOnly(() -> new Read(sources.askedIn(round),
                f.sourceId() == null ? null : sources.find(f.sourceId()).orElseThrow(TreasuryAccess::notFound),
                f.sourceId() == null ? data.askedIn(round) : data.askedFor(f.sourceId())));
        Map<UUID, List<PaymentData.Row>> asked = r.rows().stream().collect(Collectors.groupingBy(PaymentData.Row::memberId));
        Map<UUID, PaymentManagement.Member> members = payments.members(asked.keySet());
        List<Row> all = asked.entrySet().stream().map(e -> row(members.get(e.getKey()), e.getValue(), today)).sorted(bySurnames()).toList();
        Set<UUID> named = text == null ? Set.of() : groups.named(text);
        List<Row> shown = all.stream().filter(x -> text == null || named.contains(x.member().id()))
                .filter(x -> f.sectionId() == null || (x.inGroup() && x.member().section().id().equals(f.sectionId())))
                .filter(x -> f.state() == null || is(x, f.state())).toList();
        return new Board(r.sources(), r.source(), r.source() == null ? List.of() : parts(r.rows()), all.size(),
                all.stream().mapToLong(Row::askedCents).sum(), all.stream().mapToLong(Row::paidCents).sum(), shown);
    }

    private static Row row(PaymentManagement.Member m, List<PaymentData.Row> asked, LocalDate today) {
        long total = asked.stream().mapToLong(PaymentData.Row::amountCents).sum();
        long paid = asked.stream().filter(p -> Payments.PAID.equals(p.status())).mapToLong(PaymentData.Row::amountCents).sum();
        return new Row(m, m.section() != null, total, paid, total - paid, asked.stream().map(p -> new BoardPayment(p.id(), p.title(), p.position(),
                p.amountCents(), p.status(), p.overdue(today), p.byHand() == null ? null : p.byHand().method())).toList());
    }

    private static boolean is(Row r, String state) {
        return switch (state) {
            case OVERDUE -> r.payments().stream().anyMatch(BoardPayment::overdue);
            case LEFT -> r.leftCents() > 0;
            default -> r.leftCents() == 0;
        };
    }

    private static Comparator<Row> bySurnames() {
        Collator c = Collator.getInstance(Locale.of("es"));
        return Comparator.comparing((Row r) -> r.member().surnames(), c).thenComparing(r -> r.member().name(), c).thenComparing(r -> r.member().id());
    }

    private static List<Part> parts(List<PaymentData.Row> rows) {
        Map<Integer, Map<LocalDate, Long>> days = rows.stream().collect(Collectors.groupingBy(PaymentData.Row::position, TreeMap::new,
                Collectors.groupingBy(PaymentData.Row::dueDate, TreeMap::new, Collectors.counting())));
        return days.entrySet().stream().map(e -> new Part(e.getKey(), e.getValue().entrySet().stream()
                .max(Map.Entry.<LocalDate, Long>comparingByValue()).orElseThrow().getKey())).toList();
    }

    // --- By hand ---

    @Override
    public List<PaymentManagement.Payment> record(UUID id, Collection<UUID> paymentIds, Received received) {
        UUID account = access.manage();
        LocalDate today = access.today();
        Set<UUID> ids = Set.copyOf(paymentIds);
        if (id == null || ids.isEmpty() || ids.size() > MAX_PAYMENTS) {
            throw TreasuryAccess.invalid(id == null ? "id" : "paymentIds");
        }
        Received how = checked(received, today);
        UUID me = people.me().map(NoticeAudiences.PersonName::personId).orElse(null);
        String group = access.groupName();
        Map<UUID, PaymentManagement.Member> members = payments.members(db.tx().readOnly(() -> all(ids)).stream().map(PaymentData.Row::memberId)
                .collect(Collectors.toSet()));
        db.tx().inGroup(() -> {
            List<PaymentData.Row> rows = data.lock(ids);
            if (known(id, ids, how)) {
                return null;
            }
            List<UUID> closed = rows.stream().filter(p -> !p.toPay()).map(PaymentData.Row::id).toList();
            if (!closed.isEmpty()) {
                throw new BusinessError("payments-not-open", 409, Map.of("paymentIds", closed));
            }
            rows.stream().collect(Collectors.groupingBy(PaymentControlJdbc::receiptOf, LinkedHashMap::new, Collectors.toList())).values()
                    .forEach(paid -> book.paid(paid, written(id, paid, how, account, me), PaymentBook.Actor.kraal(account), today,
                            PaymentManagementJdbc.content(paid, group, members.get(paid.getFirst().memberId()), how.receivedOn(), how.method())));
            return null;
        });
        return payments.views(db.tx().readOnly(() -> all(ids)), today);
    }

    private static Received checked(Received r, LocalDate today) {
        if (r.method() == null || !METHODS.contains(r.method())) {
            throw TreasuryAccess.invalid("method");
        }
        received(r.receivedOn(), today, "receivedOn");
        String note = r.note() == null || r.note().isBlank() ? null : r.note().strip();
        if (note != null && note.length() > MAX_TEXT) {
            throw TreasuryAccess.invalid("note");
        }
        return new Received(r.method(), r.receivedOn(), note);
    }

    /** Up to a year ago: something older was closed long since. */
    static void received(LocalDate day, LocalDate today, String field) {
        if (day == null || day.isAfter(today) || day.isBefore(today.minusYears(1))) {
            throw TreasuryAccess.invalid(field);
        }
    }

    static String reason(String text) {
        String t = text == null ? "" : text.strip();
        if (t.isEmpty() || t.length() > MAX_TEXT) {
            throw TreasuryAccess.invalid("reason");
        }
        return t;
    }

    private List<PaymentData.Row> all(Set<UUID> ids) {
        List<PaymentData.Row> rows = data.find(ids);
        if (rows.size() < ids.size()) {
            throw TreasuryAccess.notFound();
        }
        return rows;
    }

    /** The parts of the same fee or signup share it. */
    private static List<UUID> receiptOf(PaymentData.Row p) {
        return List.of(p.memberId(), Optional.ofNullable(p.feeId()).or(() -> Optional.ofNullable(p.signupId())).orElse(p.id()));
    }

    private boolean known(UUID batch, Set<UUID> ids, Received how) {
        record Marked(UUID payment, String method, LocalDate receivedOn, String note) {
        }
        List<Marked> before = db.jdbc().sql("""
                select x.payment_id, h.method, h.received_on, h.note from payment_by_hand h join payment_by_hand_pays x on x.by_hand_id = h.id
                where h.batch_id = ?""").param(batch)
                .query((rs, n) -> new Marked(rs.getObject(1, UUID.class), rs.getString(2), rs.getObject(3, LocalDate.class), rs.getString(4))).list();
        if (!before.isEmpty() && !(before.stream().map(Marked::payment).collect(Collectors.toSet()).equals(ids)
                && before.stream().allMatch(m -> new Received(m.method(), m.receivedOn(), m.note()).equals(how)))) {
            throw new BusinessError("conflict", 409);
        }
        return !before.isEmpty();
    }

    private UUID written(UUID batch, List<PaymentData.Row> paid, Received how, UUID account, UUID person) {
        UUID tenant = CurrentContext.tenantRequired();
        UUID id = Ids.newId();
        db.jdbc().sql("""
                insert into payment_by_hand (id, tenant_id, batch_id, payment_id, method, received_on, note, recorded_by_account_id, recorded_by_person_id,
                  recorded_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                .params(id, tenant, batch, PaymentBook.lead(paid).id(), how.method(), how.receivedOn(), how.note(), account, person,
                        Timestamp.from(clock.instant())).update();
        paid.forEach(p -> db.jdbc().sql("insert into payment_by_hand_pays (tenant_id, by_hand_id, payment_id) values (?, ?, ?)")
                .params(tenant, id, p.id()).update());
        return id;
    }

    @Override
    public PaymentManagement.Detail undo(UUID paymentId, String text) {
        UUID account = access.manage();
        String reason = reason(text);
        db.tx().inGroup(() -> {
            Set<UUID> shared = new HashSet<>(db.jdbc().sql("""
                    select o.payment_id from payment_by_hand_pays x join payment_by_hand h on h.id = x.by_hand_id
                    join payment_by_hand_pays o on o.by_hand_id = h.id where x.payment_id = ? and h.undone_at is null""")
                    .param(paymentId).query(UUID.class).list());
            shared.add(paymentId);
            List<PaymentData.Row> paid = data.lock(shared); // All in the same order, so that two of them do not wait for each other.
            PaymentData.Row p = paid.stream().filter(x -> x.id().equals(paymentId)).findFirst().orElseThrow(TreasuryAccess::notFound);
            Optional<UUID> byHand = db.jdbc().sql("""
                    select h.id from payment_by_hand_pays x join payment_by_hand h on h.id = x.by_hand_id where x.payment_id = ? and h.undone_at is null""")
                    .param(paymentId).query(UUID.class).optional();
            if (byHand.isEmpty()) {
                if (Payments.PAID.equals(p.status()) || data.byHand(paymentId).isEmpty()) {
                    throw new BusinessError("payment-not-by-hand", 409);
                }
                return null; // It was undone before.
            }
            if (!data.refunds(paid.stream().map(PaymentData.Row::id).toList()).isEmpty()) {
                throw new BusinessError("payment-has-refund", 409);
            }
            db.jdbc().sql("update payment_by_hand set undone_by_account_id = ?, undone_at = ?, undone_reason = ? where id = ?")
                    .params(account, Timestamp.from(clock.instant()), reason, byHand.get()).update();
            book.reopened(paid, PaymentBook.Actor.kraal(account));
            return null;
        });
        return payments.read(paymentId);
    }
}
