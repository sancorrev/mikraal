package app.mikraal.treasury.internal;

import app.mikraal.groups.api.BillableMembers;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.language.Language;
import app.mikraal.treasury.api.PaymentManagement;
import app.mikraal.treasury.api.Payments;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.context.i18n.LocaleContextHolder;

/** Package 13. The treasury's side of the payments. */
class PaymentManagementJdbc implements PaymentManagement {

    static final int PAGE = 50;
    static final int MAX_TITLE = 100;
    static final int MAX_CENTS = 1_000_000;
    static final int MAX_YEARS_AHEAD = 2;
    private static final int MAX_MESSAGE = 500;
    private static final int MAX_SEARCH = 100;
    private static final Set<String> FILTERS = Set.of(Payments.PENDING, Payments.IN_REVIEW, Payments.PAID, Payments.REJECTED, Payments.CANCELLED,
            OVERDUE, REFUND_DUE);

    private final ModuleDb db;
    private final PaymentData data;
    private final PaymentBook book;
    private final ProofFiles files;
    private final Receipts receipts;
    private final TreasurySettingsJdbc settings;
    private final TreasuryAccess access;
    private final BillableMembers groups;
    private final NoticeAudiences people;
    private final Audit audit;
    private final Clock clock;

    PaymentManagementJdbc(ModuleDb db, PaymentData data, PaymentBook book, ProofFiles files, Receipts receipts, TreasurySettingsJdbc settings,
                          TreasuryAccess access, BillableMembers groups, NoticeAudiences people, Audit audit, Clock clock) {
        this.db = db;
        this.data = data;
        this.book = book;
        this.files = files;
        this.receipts = receipts;
        this.settings = settings;
        this.access = access;
        this.groups = groups;
        this.people = people;
        this.audit = audit;
        this.clock = clock;
    }

    @Override
    public Summary summary() {
        access.manage();
        LocalDate today = access.today();
        return db.tx().readOnly(() -> db.jdbc().sql("""
                select count(*) filter (where status in ('pending', 'rejected')),
                  coalesce(sum(amount_cents) filter (where status in ('pending', 'rejected')), 0),
                  count(*) filter (where status in ('pending', 'rejected') and due_date < ?),
                  coalesce(sum(amount_cents) filter (where status in ('pending', 'rejected') and due_date < ?), 0),
                  (select count(*) from proof where status = 'sent'),
                  (select count(*) from refund where outcome is null), (select count(*) from payment_plan where status = 'proposed')
                from payment""").params(today, today)
                .query((rs, n) -> new Summary(rs.getInt(1), rs.getLong(2), rs.getInt(3), rs.getLong(4), rs.getInt(5), rs.getInt(6), rs.getInt(7)))
                .single());
    }

    @Override
    public Page list(Search s) {
        access.manage();
        if (s.status() != null && !FILTERS.contains(s.status())) {
            throw TreasuryAccess.invalid("status");
        }
        String text = s.text() == null || s.text().isBlank() ? null : s.text().strip();
        if (text != null && text.length() > MAX_SEARCH) {
            throw TreasuryAccess.invalid("search");
        }
        LocalDate today = access.today();
        Set<UUID> named = text == null ? Set.of() : groups.named(text);
        List<PaymentData.Row> rows = db.tx().readOnly(() -> data.search(s.status(), s.memberId(), text, named, s.before(), today, PAGE + 1));
        return new Page(views(rows.subList(0, Math.min(PAGE, rows.size())), today), rows.size() > PAGE);
    }

    List<Payment> views(List<PaymentData.Row> rows, LocalDate today) {
        Map<UUID, Member> members = members(rows.stream().map(PaymentData.Row::memberId).collect(Collectors.toSet()));
        Map<UUID, Refund> refunds = db.tx().readOnly(() -> data.refunds(rows.stream().map(PaymentData.Row::id).toList()));
        return rows.stream().map(r -> view(r, members.get(r.memberId()), refunds.get(r.id()), today)).toList();
    }

    private static Payment view(PaymentData.Row r, Member m, Refund refund, LocalDate today) {
        return new Payment(r.id(), m, r.kind(), r.title(), r.instalment(), r.amountCents(), r.dueDate(), r.status(), r.overdue(today),
                r.reference(), r.sentAt(), r.paidAt(), refund, r.together(), r.byHand());
    }

    /** Also of whoever left: what they paid stays. Without a name if the group no longer keeps it. */
    Map<UUID, Member> members(Collection<UUID> ids) {
        Map<UUID, NoticeAudiences.PersonName> names = people.people(ids);
        Map<UUID, UUID> where = people.sectionsOf(ids);
        var sections = people.sections(Set.copyOf(where.values()));
        return ids.stream().collect(Collectors.toMap(id -> id, id -> {
            NoticeAudiences.PersonName n = names.get(id);
            UUID section = where.get(id);
            return new Member(id, n == null ? "" : n.name(), n == null ? "" : n.surnames(), section == null ? null : section(sections.get(section)));
        }));
    }

    static Section section(app.mikraal.groups.api.Families.Section s) {
        return s == null ? null : new Section(s.id(), s.name(), s.type());
    }

    @Override
    public Detail detail(UUID id) {
        access.manage();
        return read(id);
    }

    Detail read(UUID id) {
        LocalDate today = access.today();
        record Raw(PaymentData.Row row, List<PaymentData.ProofRow> proofs, List<PaymentData.StepRow> steps, List<PaymentData.HandRow> byHand, Payments.Receipt receipt) {
        }
        Raw r = db.tx().readOnly(() -> new Raw(data.find(id).orElseThrow(TreasuryAccess::notFound), data.proofs(id), data.steps(id),
                data.byHand(id), receipts.of(id).orElse(null)));
        Map<UUID, NoticeAudiences.PersonName> senders = people.people(Stream.concat(r.proofs().stream().map(PaymentData.ProofRow::person),
                r.byHand().stream().map(PaymentData.HandRow::person).filter(Objects::nonNull)).collect(Collectors.toSet()));
        return new Detail(views(List.of(r.row()), today).getFirst(), r.row().baseCents(), r.row().discountCents(), r.row().adjustmentReason(),
                r.row().activityId(), r.row().orderFormId(), r.row().verifiedCents(), r.proofs().stream().map(p -> proof(p, senders.get(p.person()))).toList(),
                r.steps().stream().map(s -> new Step(s.from(), s.to(), s.actor(), s.reason(), s.at())).toList(),
                r.byHand().stream().map(h -> byHand(h, h.person() == null ? null : senders.get(h.person()))).toList(), r.receipt());
    }

    private static HandRecord byHand(PaymentData.HandRow h, NoticeAudiences.PersonName by) {
        return new HandRecord(h.method(), h.receivedOn(), h.note(), by == null ? null : by.name(), by == null ? null : by.surnames(), h.recordedAt(),
                h.receiptNumber(), h.undoneAt(), h.undoneReason());
    }

    private static Proof proof(PaymentData.ProofRow p, NoticeAudiences.PersonName by) {
        return new Proof(p.id(), p.status(), p.mimeType(), p.sentAt(), by == null ? null : by.name(), by == null ? null : by.surnames(),
                p.reviewedAt(), p.familyMessage());
    }

    @Override
    public List<Member> members() {
        access.manage();
        return groups.current().stream().map(m -> new Member(m.id(), m.name(), m.surnames(), section(m.section()))).toList();
    }

    static String title(String text) {
        String t = text == null ? "" : text.strip();
        if (t.isEmpty() || t.length() > MAX_TITLE || t.chars().anyMatch(Character::isISOControl)) {
            throw TreasuryAccess.invalid("title");
        }
        return t;
    }

    static LocalDate dueDate(LocalDate day, LocalDate today, String field) {
        if (day == null || day.isBefore(today) || day.isAfter(today.plusYears(MAX_YEARS_AHEAD))) {
            throw TreasuryAccess.invalid(field);
        }
        return day;
    }

    static int amount(int cents, String field) {
        if (cents < 1 || cents > MAX_CENTS) {
            throw TreasuryAccess.invalid(field);
        }
        return cents;
    }

    static BusinessError noOpenRound() {
        return new BusinessError("no-open-round", 409);
    }

    @Override
    public Detail create(UUID id, UUID memberId, String title, int amountCents, LocalDate dueDate) {
        UUID account = access.manage();
        if (id == null || memberId == null) {
            throw TreasuryAccess.invalid(id == null ? "id" : "memberId");
        }
        String name = title(title);
        amount(amountCents, "amountCents");
        if (db.tx().readOnly(() -> known(id, memberId, name, amountCents, dueDate))) {
            return read(id);
        }
        LocalDate due = dueDate(dueDate, access.today(), "dueDate");
        if (!people.sectionsOf(Set.of(memberId)).containsKey(memberId)) {
            throw TreasuryAccess.invalid("memberId");
        }
        UUID round = groups.openRound().orElseThrow(PaymentManagementJdbc::noOpenRound).id();
        db.tx().inGroup(() -> {
            settings.required();
            if (book.request(new PaymentBook.New(id, memberId, round, Payments.INDIVIDUAL, null, null, null, null, null, null, name, amountCents, 0, amountCents,
                    null, due), PaymentBook.Actor.kraal(account))) {
                book.announce(memberId, List.of(id));
            } else if (!known(id, memberId, name, amountCents, dueDate)) {
                throw conflict(); // The id exists in another group.
            }
            return null;
        });
        return read(id);
    }

    private boolean known(UUID id, UUID member, String title, int cents, LocalDate due) {
        Optional<PaymentData.Row> r = data.find(id);
        if (r.isPresent() && !(r.get().kind().equals(Payments.INDIVIDUAL) && r.get().memberId().equals(member) && r.get().title().equals(title)
                && r.get().amountCents() == cents && r.get().dueDate().equals(due))) {
            throw conflict();
        }
        return r.isPresent();
    }

    private static BusinessError conflict() {
        return new BusinessError("conflict", 409);
    }

    private PaymentData.ProofRow proofOf(UUID payment, UUID proof) {
        return data.proof(proof).filter(p -> p.sentAt() != null && data.paidWith(proof).contains(payment)).orElseThrow(TreasuryAccess::notFound);
    }

    /** One that already had its answer does not get another, even if a later one is now in review. */
    private static void requireWaiting(PaymentData.ProofRow p, PaymentData.Row r) {
        if (!ProofFiles.SENT.equals(p.status())) {
            throw PaymentStateMachine.notOpen(r.status());
        }
    }

    /** The proof says which one was looked at: if the family sent another meanwhile, it has to be looked at too. */
    @Override
    public Detail verify(UUID id, UUID proofId) {
        UUID account = access.manage();
        if (proofId == null) {
            throw TreasuryAccess.invalid("proofId");
        }
        PaymentData.Row before = db.tx().readOnly(() -> data.find(id)).orElseThrow(TreasuryAccess::notFound);
        LocalDate today = access.today();
        String group = access.groupName();
        Member m = members(Set.of(before.memberId())).get(before.memberId());
        db.tx().inGroup(() -> {
            List<PaymentData.Row> transfer = transfer(id, proofId);
            PaymentData.ProofRow p = proofOf(id, proofId);
            if (ProofFiles.ACCEPTED.equals(p.status())) {
                return null;
            }
            requireWaiting(p, transfer.getFirst());
            reviewed(p, ProofFiles.ACCEPTED, account, null);
            book.paid(transfer, PaymentBook.Actor.kraal(account), today, content(transfer, group, m, today, null));
            return null;
        });
        return read(id);
    }

    /** All that the proof pays, locked. */
    private List<PaymentData.Row> transfer(UUID payment, UUID proof) {
        proofOf(payment, proof);
        return data.lock(data.paidWith(proof));
    }

    /** @param method only if it is marked by hand */
    static Receipts.Content content(List<PaymentData.Row> transfer, String group, Member member, LocalDate paidOn, String method) {
        PaymentData.Row first = PaymentBook.lead(transfer);
        String parts = first.instalment() == null ? null : transfer.stream().sorted(Comparator.comparingInt(PaymentData.Row::position))
                .map(p -> String.valueOf(p.position())).collect(Collectors.joining(", ")) + "/" + first.instalment().of();
        return new Receipts.Content(group, (member.name() + " " + member.surnames()).strip(), first.title(), parts, transfer.stream().mapToInt(PaymentData.Row::baseCents).sum(),
                transfer.stream().mapToInt(PaymentData.Row::discountCents).sum(), transfer.stream().mapToInt(PaymentData.Row::amountCents).sum(),
                first.reference(), paidOn, method);
    }

    @Override
    public Detail reject(UUID id, UUID proofId, String familyMessage) {
        UUID account = access.manage();
        String message = familyMessage == null ? "" : familyMessage.strip();
        if (proofId == null || message.isEmpty() || message.length() > MAX_MESSAGE) {
            throw TreasuryAccess.invalid(proofId == null ? "proofId" : "familyMessage");
        }
        db.tx().inGroup(() -> {
            List<PaymentData.Row> transfer = transfer(id, proofId);
            PaymentData.ProofRow p = proofOf(id, proofId);
            if (ProofFiles.REJECTED.equals(p.status())) {
                return null;
            }
            requireWaiting(p, transfer.getFirst());
            reviewed(p, ProofFiles.REJECTED, account, message);
            book.rejected(transfer, PaymentBook.Actor.kraal(account));
            return null;
        });
        return read(id);
    }

    private void reviewed(PaymentData.ProofRow p, String status, UUID account, String message) {
        db.jdbc().sql("update proof set status = ?, reviewed_by_account_id = ?, reviewed_at = ?, family_message = ? where id = ?")
                .params(status, account, Timestamp.from(clock.instant()), message, p.id()).update();
    }

    @Override
    public Detail cancel(UUID id) {
        UUID account = access.manage();
        db.tx().inGroup(() -> {
            PaymentData.Row r = data.lock(id).orElseThrow(TreasuryAccess::notFound);
            if (!Payments.CANCELLED.equals(r.status())) {
                book.waive(r, PaymentBook.Actor.kraal(account));
            }
            return null;
        });
        return read(id);
    }

    @Override
    public Detail settleRefund(UUID id, String outcome) {
        UUID account = access.manage();
        if (!REFUNDED.equals(outcome) && !NOT_REFUNDED.equals(outcome)) {
            throw TreasuryAccess.invalid("outcome");
        }
        db.tx().inGroup(() -> {
            data.lock(id).orElseThrow(TreasuryAccess::notFound);
            Refund r = data.refunds(List.of(id)).get(id);
            if (r == null || (r.outcome() != null && !r.outcome().equals(outcome))) {
                throw new BusinessError("refund-not-due", 409);
            }
            return db.jdbc().sql("update refund set outcome = ?, settled_at = ?, settled_by_account_id = ? where payment_id = ? and outcome is null")
                    .params(outcome, Timestamp.from(clock.instant()), account, id).update();
        });
        return read(id);
    }

    @Override
    public Payments.Link proofLink(UUID id, UUID proofId) {
        UUID account = access.manage();
        PaymentData.Row r = db.tx().readOnly(() -> {
            proofOf(id, proofId);
            return data.find(id).orElseThrow(TreasuryAccess::notFound);
        });
        audit.register("treasury.proof", "read", r.memberId(), "file-link");
        return files.link(proofId, account);
    }

    @Override
    public Payments.File receipt(UUID id) {
        access.manage();
        ZoneId zone = access.zone();
        Language language = Language.of(LocaleContextHolder.getLocale());
        CurrentContext.tenantRequired();
        return db.tx().readOnly(() -> receipts.pdf(id, zone, language)).orElseThrow(TreasuryAccess::notFound);
    }
}
