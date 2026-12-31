package app.mikraal.app.bff.kraal;

import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.PaymentManagement;
import app.mikraal.treasury.api.Payments;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Package 13. The group's payments, for whoever handles its money. The rules and permissions are in the module. */
@RestController("kraalPaymentsController")
class PaymentsController {

    record PaymentSection(UUID id, String name, String type) {
    }

    record PayingMember(UUID id, String name, String surnames, PaymentSection section) {
    }

    record PayingMembers(List<PayingMember> members) {
    }

    record KraalInstalment(int position, int of) {
    }

    record PaymentRefund(String reason, Instant since, String outcome, Instant settledAt) {
    }

    record KraalPayment(UUID id, PayingMember member, String kind, String title, KraalInstalment instalment, int amountCents, LocalDate dueDate,
                        String status, boolean overdue, String reference, Instant sentAt, Instant paidAt, PaymentRefund refund,
                        KraalPaidTogether together, PaidByHand byHand) {
    }

    record PaidByHand(String method, LocalDate receivedOn) {
    }

    record HandRecord(String method, LocalDate receivedOn, String note, String name, String surnames, Instant recordedAt, String receiptNumber,
                      Instant undoneAt, String undoneReason) {
    }

    record KraalPaidTogether(UUID paymentId, String reference, int amountCents, int payments) {
    }

    record KraalPayments(List<KraalPayment> payments, boolean hasMore) {
    }

    record PaymentsSummary(int toPay, long toPayCents, int overdue, long overdueCents, int inReview, int refundsDue, int plansToConfirm) {
    }

    record KraalProof(UUID id, String status, String mimeType, Instant sentAt, String name, String surnames, Instant reviewedAt,
                      String familyMessage) {
    }

    record PaymentStep(String from, String to, String actor, String reason, Instant at) {
    }

    record KraalReceipt(String number, Instant issuedAt) {
    }

    record KraalPaymentDetail(KraalPayment payment, int baseCents, int siblingDiscountCents, String adjustmentReason, UUID activityId, UUID orderFormId,
                              Integer verifiedCents, List<KraalProof> proofs, List<PaymentStep> steps, List<HandRecord> handRecords,
                              KraalReceipt receipt) {
    }

    record NewPayment(UUID id, UUID memberId, String title, Integer amountCents, LocalDate dueDate) {
    }

    record ProofVerification(UUID proofId) {
    }

    record ProofRejection(UUID proofId, String familyMessage) {
    }

    record RefundSettlement(String outcome) {
    }

    private final PaymentManagement payments;

    PaymentsController(PaymentManagement payments) {
        this.payments = payments;
    }

    @GetMapping(path = "/v1/kraal/payments-summary", produces = "application/json")
    PaymentsSummary summary() {
        PaymentManagement.Summary s = payments.summary();
        return new PaymentsSummary(s.toPay(), s.toPayCents(), s.overdue(), s.overdueCents(), s.inReview(), s.refundsDue(), s.plansToConfirm());
    }

    @GetMapping(path = "/v1/kraal/payments", produces = "application/json")
    KraalPayments list(@RequestParam(required = false) String status, @RequestParam(required = false) UUID memberId,
                       @RequestParam(required = false) String search, @RequestParam(required = false) UUID before) {
        PaymentManagement.Page p = RequestMemo.during(() -> payments.list(new PaymentManagement.Search(status, memberId, search, before)));
        return new KraalPayments(p.payments().stream().map(PaymentsController::view).toList(), p.hasMore());
    }

    @GetMapping(path = "/v1/kraal/payment-members", produces = "application/json")
    PayingMembers members() {
        return new PayingMembers(payments.members().stream().map(PaymentsController::member).toList());
    }

    @PostMapping(path = "/v1/kraal/payments", consumes = "application/json", produces = "application/json")
    KraalPaymentDetail create(@RequestBody NewPayment b) {
        if (b.amountCents() == null) {
            throw new BusinessError("invalid-request", 400, Map.of("fields", List.of("amountCents")));
        }
        return view(payments.create(b.id(), b.memberId(), b.title(), b.amountCents(), b.dueDate()));
    }

    @GetMapping(path = "/v1/kraal/payments/{id}", produces = "application/json")
    KraalPaymentDetail detail(@PathVariable UUID id) {
        return view(RequestMemo.during(() -> payments.detail(id)));
    }

    @PostMapping(path = "/v1/kraal/payments/{id}/verify", consumes = "application/json", produces = "application/json")
    KraalPaymentDetail verify(@PathVariable UUID id, @RequestBody ProofVerification b) {
        return view(payments.verify(id, b.proofId()));
    }

    @PostMapping(path = "/v1/kraal/payments/{id}/reject", consumes = "application/json", produces = "application/json")
    KraalPaymentDetail reject(@PathVariable UUID id, @RequestBody ProofRejection b) {
        return view(payments.reject(id, b.proofId(), b.familyMessage()));
    }

    @PostMapping(path = "/v1/kraal/payments/{id}/cancel", produces = "application/json")
    KraalPaymentDetail cancel(@PathVariable UUID id) {
        return view(payments.cancel(id));
    }

    @PostMapping(path = "/v1/kraal/payments/{id}/refund", consumes = "application/json", produces = "application/json")
    KraalPaymentDetail settleRefund(@PathVariable UUID id, @RequestBody RefundSettlement b) {
        return view(payments.settleRefund(id, b.outcome()));
    }

    @GetMapping(path = "/v1/kraal/payments/{id}/proofs/{proofId}/link", produces = "application/json")
    DocumentReviewController.FileLink proofLink(@PathVariable UUID id, @PathVariable UUID proofId) {
        Payments.Link l = payments.proofLink(id, proofId);
        return new DocumentReviewController.FileLink(DocumentReviewController.url(l.token()), l.expiresAt());
    }

    @GetMapping(path = "/v1/kraal/payments/{id}/receipt", produces = "application/pdf")
    ResponseEntity<byte[]> receipt(@PathVariable UUID id) {
        Payments.File f = payments.receipt(id);
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(f.name()).build().toString())
                .header("X-Content-Type-Options", "nosniff").body(f.content());
    }

    static PaymentSection section(PaymentManagement.Section s) {
        return s == null ? null : new PaymentSection(s.id(), s.name(), s.type());
    }

    static PayingMember member(PaymentManagement.Member m) {
        return new PayingMember(m.id(), m.name(), m.surnames(), section(m.section()));
    }

    static KraalInstalment instalment(Payments.Instalment i) {
        return i == null ? null : new KraalInstalment(i.position(), i.of());
    }

    static KraalPayment view(PaymentManagement.Payment p) {
        PaymentManagement.Refund r = p.refund();
        Payments.Together t = p.together();
        return new KraalPayment(p.id(), member(p.member()), p.kind(), p.title(), instalment(p.instalment()), p.amountCents(), p.dueDate(), p.status(),
                p.overdue(), p.reference(), p.sentAt(), p.paidAt(), r == null ? null : new PaymentRefund(r.reason(), r.since(), r.outcome(), r.settledAt()),
                t == null ? null : new KraalPaidTogether(t.paymentId(), t.reference(), t.amountCents(), t.payments()),
                p.byHand() == null ? null : new PaidByHand(p.byHand().method(), p.byHand().receivedOn()));
    }

    static KraalPaymentDetail view(PaymentManagement.Detail d) {
        return new KraalPaymentDetail(view(d.payment()), d.baseCents(), d.siblingDiscountCents(), d.adjustmentReason(), d.activityId(), d.orderFormId(),
                d.verifiedCents(), d.proofs().stream().map(p -> new KraalProof(p.id(), p.status(), p.mimeType(), p.sentAt(), p.name(), p.surnames(),
                        p.reviewedAt(), p.familyMessage())).toList(),
                d.steps().stream().map(s -> new PaymentStep(s.from(), s.to(), s.actor(), s.reason(), s.at())).toList(),
                d.handRecords().isEmpty() ? null : d.handRecords().stream().map(h -> new HandRecord(h.method(), h.receivedOn(), h.note(), h.name(), h.surnames(),
                        h.recordedAt(), h.receiptNumber(), h.undoneAt(), h.undoneReason())).toList(),
                d.receipt() == null ? null : new KraalReceipt(d.receipt().number(), d.receipt().issuedAt()));
    }
}
