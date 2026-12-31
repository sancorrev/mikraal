package app.mikraal.treasury.internal;

import app.mikraal.groups.api.BillableMembers;
import app.mikraal.groups.api.NoticeAudiences;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.access.api.Forbidden;
import app.mikraal.platform.files.UploadedFiles;
import app.mikraal.platform.language.Language;

import app.mikraal.treasury.api.FamilyPayments;
import app.mikraal.treasury.api.Payments;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.i18n.LocaleContextHolder;

/** Package 13. The family's side of the payments. */
class FamilyPaymentsJdbc implements FamilyPayments {

    private final ModuleDb db;
    private final PaymentData data;
    private final PaymentBook book;
    private final ProofFiles files;
    private final Receipts receipts;
    private final TreasurySettingsJdbc settings;
    private final TreasuryAccess access;
    private final BillableMembers groups;
    private final NoticeAudiences people;
    private final Clock clock;

    FamilyPaymentsJdbc(ModuleDb db, PaymentData data, PaymentBook book, ProofFiles files, Receipts receipts, TreasurySettingsJdbc settings,
                       TreasuryAccess access, BillableMembers groups, NoticeAudiences people, Clock clock) {
        this.db = db;
        this.data = data;
        this.book = book;
        this.files = files;
        this.receipts = receipts;
        this.settings = settings;
        this.access = access;
        this.groups = groups;
        this.people = people;
        this.clock = clock;
    }

    @Override
    public Overview overview(UUID memberId) {
        TreasuryAccess.Payer me = access.payer();
        Collection<UUID> members = memberId == null ? me.members().keySet() : Set.of(me.member(memberId).id());
        if (members.isEmpty()) {
            return new Overview(0, List.of(), List.of(), List.of());
        }
        LocalDate today = access.today();
        List<PaymentData.Row> rows = db.tx().readOnly(() -> data.ofMembers(members));
        List<Payment> toPay = rows.stream().filter(PaymentData.Row::toPay).map(r -> view(r, me, today)).toList();
        List<Payment> inReview = rows.stream().filter(r -> Payments.IN_REVIEW.equals(r.status()))
                .sorted(Comparator.comparing(PaymentData.Row::sentAt).reversed()).map(r -> view(r, me, today)).toList();
        Map<UUID, List<Payment>> paid = rows.stream().filter(r -> Payments.PAID.equals(r.status()))
                .sorted(Comparator.comparing(PaymentData.Row::paidAt).reversed())
                .collect(Collectors.groupingBy(PaymentData.Row::roundId, LinkedHashMap::new, Collectors.mapping(r -> view(r, me, today), Collectors.toList())));
        Map<UUID, String> names = paid.isEmpty() ? Map.of() : groups.roundNames(paid.keySet());
        List<Round> history = paid.entrySet().stream().map(e -> new Round(e.getKey(), names.getOrDefault(e.getKey(), ""), e.getValue()))
                .sorted(Comparator.comparing(Round::name).reversed()).toList();
        return new Overview(toPay.stream().mapToInt(Payment::amountCents).sum(), toPay, inReview, history);
    }

    private static Payment view(PaymentData.Row r, TreasuryAccess.Payer me, LocalDate today) {
        NoticeAudiences.Mine m = me.members().get(r.memberId());
        return new Payment(r.id(), new Member(m.id(), m.name(), m.isMe()), r.kind(), r.title(), r.instalment(), r.amountCents(), r.dueDate(),
                r.status(), r.overdue(today), r.sentAt(), r.paidAt(), r.activityId(), r.orderFormId(), r.together());
    }

    /** One that was cancelled is no longer the family's concern. */
    private PaymentData.Row mine(Optional<PaymentData.Row> found, TreasuryAccess.Payer me) {
        PaymentData.Row r = found.orElseThrow(TreasuryAccess::notFound);
        me.member(r.memberId());
        if (Payments.CANCELLED.equals(r.status())) {
            throw TreasuryAccess.notFound();
        }
        return r;
    }

    @Override
    public Detail detail(UUID id) {
        TreasuryAccess.Payer me = access.payer();
        LocalDate today = access.today();
        return db.tx().readOnly(() -> detail(mine(data.find(id), me), me, today));
    }

    private Detail detail(PaymentData.Row r, TreasuryAccess.Payer me, LocalDate today) {
        Account account = r.toPay() ? account(me) : null;
        return new Detail(view(r, me, today), r.reference(), r.baseCents(), r.discountCents(), account,
                data.proofs(r.id()).stream().map(p -> new Proof(p.id(), p.status(), p.sentAt(), p.account().equals(me.account()), p.familyMessage()))
                        .toList(), receipts.of(r.id()).orElse(null), account != null, account == null ? null : remaining(data.left(r)));
    }

    private static Remaining remaining(List<PaymentData.Row> left) {
        return left.size() < 2 ? null : new Remaining(left.getFirst().id(), left.getFirst().reference(),
                left.stream().mapToInt(PaymentData.Row::amountCents).sum(),
                left.stream().map(p -> new Left(p.id(), p.instalment(), p.amountCents(), p.dueDate())).toList());
    }

    private Account account(TreasuryAccess.Payer me) {
        return settings.current().map(c -> new Account(c.account().id(), c.account().holder(), c.account().iban(), c.account().since(),
                c.replaced() && !seen(c.account(), me))).orElse(null);
    }

    /** Nothing to compare with either, if everything asked of this family came after the change. */
    private boolean seen(app.mikraal.treasury.api.TreasurySettings.Account a, TreasuryAccess.Payer me) {
        return db.jdbc().sql("""
                select exists (select 1 from group_account_acknowledgement where group_account_id = ? and account_id = ?)
                  or not exists (select 1 from payment where member_id = any(?) and created_at < ?)""")
                .params(a.id(), me.account(), me.members().keySet().toArray(UUID[]::new), Timestamp.from(a.since()))
                .query(Boolean.class).single();
    }

    @Override
    public Payments.Upload startProof(UUID paymentId, UUID proofId, String mimeType, long size, String name, Set<UUID> alsoPays) {
        TreasuryAccess.Payer me = access.payer();
        String mime = UploadedFiles.declared(mimeType, size);
        UUID person = people.me().orElseThrow(Forbidden::new).personId();
        return db.tx().inGroup(() -> {
            PaymentData.Row r = mine(data.find(paymentId), me);
            open(r);
            if (!alsoPays.isEmpty()) {
                requireAllThatIsLeft(r, alsoPays);
            }
            return files.start(r.id(), alsoPays, me.account(), person, proofId, mime, size, name);
        });
    }

    /** From the first of them, so that whoever pays it writes the same reference. */
    private void requireAllThatIsLeft(PaymentData.Row first, Set<UUID> others) {
        List<UUID> left = data.left(first).stream().map(PaymentData.Row::id).toList();
        if (!left.getFirst().equals(first.id()) || !Set.copyOf(left.subList(1, left.size())).equals(others)) {
            throw new BusinessError("payments-left-changed", 409);
        }
    }

    private void open(PaymentData.Row r) {
        if (!r.toPay()) {
            throw PaymentStateMachine.notOpen(r.status());
        }
        settings.required();
    }

    @Override
    public Detail sendProof(UUID paymentId, UUID proofId) {
        TreasuryAccess.Payer me = access.payer();
        LocalDate today = access.today();
        Optional<BusinessError> refused = db.tx().inGroup(() -> {
            mine(data.find(paymentId), me);
            Set<UUID> paid = data.paidWith(proofId);
            List<PaymentData.Row> transfer = data.lock(paid.isEmpty() ? Set.of(paymentId) : paid);
            PaymentData.ProofRow f = own(paymentId, proofId, me);
            if (f.sentAt() != null) {
                return Optional.empty();
            }
            PaymentData.Row first = transfer.stream().filter(p -> p.id().equals(f.paymentId())).findFirst().orElseThrow(TreasuryAccess::notFound);
            open(first);
            if (transfer.size() > 1) {
                requireAllThatIsLeft(first, transfer.stream().map(PaymentData.Row::id).filter(p -> !p.equals(first.id())).collect(Collectors.toSet()));
            }
            Optional<BusinessError> e = files.send(f);
            if (e.isEmpty()) {
                book.sent(transfer, me.account());
            }
            return e;
        });
        if (refused.isPresent()) {
            throw refused.get();
        }
        return db.tx().readOnly(() -> detail(mine(data.find(paymentId), me), me, today));
    }

    private PaymentData.ProofRow own(UUID payment, UUID proof, TreasuryAccess.Payer me) {
        return data.proof(proof).filter(f -> data.paidWith(proof).contains(payment) && f.account().equals(me.account())).orElseThrow(TreasuryAccess::notFound);
    }

    @Override
    public Payments.Link proofLink(UUID paymentId, UUID proofId) {
        TreasuryAccess.Payer me = access.payer();
        PaymentData.ProofRow f = db.tx().readOnly(() -> own(mine(data.find(paymentId), me).id(), proofId, me));
        if (f.sentAt() == null) {
            throw TreasuryAccess.notFound();
        }
        return files.link(f.id(), me.account());
    }

    @Override
    public Payments.File receipt(UUID paymentId) {
        TreasuryAccess.Payer me = access.payer();
        ZoneId zone = access.zone();
        Language language = Language.of(LocaleContextHolder.getLocale());
        return db.tx().readOnly(() -> receipts.pdf(mine(data.find(paymentId), me).id(), zone, language)).orElseThrow(TreasuryAccess::notFound);
    }

    @Override
    public void acknowledgeAccount(UUID groupAccountId) {
        TreasuryAccess.Payer me = access.payer();
        if (me.members().isEmpty()) {
            throw new Forbidden();
        }
        db.tx().inGroup(() -> {
            settings.current().filter(c -> c.account().id().equals(groupAccountId)).orElseThrow(TreasuryAccess::notFound);
            return db.jdbc().sql("""
                    insert into group_account_acknowledgement (tenant_id, group_account_id, account_id, acknowledged_at) values (?, ?, ?, ?)
                    on conflict do nothing""")
                    .params(CurrentContext.tenantRequired(), groupAccountId, me.account(), Timestamp.from(clock.instant())).update();
        });
    }
}
