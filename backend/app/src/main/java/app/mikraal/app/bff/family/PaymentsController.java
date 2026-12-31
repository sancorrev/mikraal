package app.mikraal.app.bff.family;

import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.FamilyPayments;
import app.mikraal.treasury.api.Payments;
import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;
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

/** Package 13. What there is to pay, the proof of the transfer and the receipt. The rules and permissions are in the module. */
@RestController("familyPaymentsController")
class PaymentsController {

    record PaymentMember(UUID id, String name, boolean isMe) {
    }

    record FamilyInstalment(int position, int of) {
    }

    record FamilyPayment(UUID id, PaymentMember member, String kind, String title, FamilyInstalment instalment, int amountCents, LocalDate dueDate,
                         String status, boolean overdue, Instant sentAt, Instant paidAt, UUID activityId, UUID orderFormId,
                         FamilyPaidTogether together) {
    }

    record FamilyPaidTogether(UUID paymentId, String reference, int amountCents, int payments) {
    }

    record FamilyPaymentLeft(UUID id, FamilyInstalment instalment, int amountCents, LocalDate dueDate) {
    }

    record FamilyPaymentsLeft(UUID paymentId, String reference, int amountCents, List<FamilyPaymentLeft> payments) {
    }

    record FamilyPaymentRound(UUID id, String name, List<FamilyPayment> payments) {
    }

    record FamilyPaymentsOverview(int toPayCents, List<FamilyPayment> toPay, List<FamilyPayment> inReview, List<FamilyPaymentRound> history) {
    }

    record PaymentAccount(UUID id, String holder, String iban, Instant since, boolean changed) {
    }

    record FamilyProof(UUID id, String status, Instant sentAt, boolean sentByMe, String familyMessage) {
    }

    record FamilyReceipt(String number, Instant issuedAt) {
    }

    record FamilyPaymentDetail(FamilyPayment payment, String reference, int baseCents, int siblingDiscountCents, PaymentAccount account,
                               List<FamilyProof> proofs, FamilyReceipt receipt, boolean canSend, FamilyPaymentsLeft remaining) {
    }

    record NewProofFile(UUID id, String mimeType, Long size, String name, List<UUID> alsoPays) {
    }

    record ProofUpload(UUID id, URI uploadUrl, String method, Map<String, String> headers, Instant expiresAt) {
    }

    /** The others, of the twelve something can be paid in. */
    private static final int MAX_PARTS = 11;

    private final FamilyPayments payments;

    PaymentsController(FamilyPayments payments) {
        this.payments = payments;
    }

    @GetMapping(path = "/v1/family/payments", produces = "application/json")
    FamilyPaymentsOverview list(@RequestParam(required = false) UUID memberId) {
        FamilyPayments.Overview o = RequestMemo.during(() -> payments.overview(memberId));
        return new FamilyPaymentsOverview(o.toPayCents(), views(o.toPay()), views(o.inReview()),
                o.history().stream().map(r -> new FamilyPaymentRound(r.id(), r.name(), views(r.payments()))).toList());
    }

    @GetMapping(path = "/v1/family/payments/{id}", produces = "application/json")
    FamilyPaymentDetail detail(@PathVariable UUID id) {
        return view(RequestMemo.during(() -> payments.detail(id)));
    }

    @PostMapping(path = "/v1/family/payments/{id}/proofs", consumes = "application/json", produces = "application/json")
    ProofUpload startProof(@PathVariable UUID id, @RequestBody NewProofFile b) {
        List<String> missing = Stream.of(b.id() == null ? "id" : null, b.mimeType() == null ? "mimeType" : null, b.size() == null ? "size" : null,
                        b.alsoPays() != null && (b.alsoPays().contains(null) || b.alsoPays().size() > MAX_PARTS) ? "alsoPays" : null)
                .filter(Objects::nonNull).toList();
        if (!missing.isEmpty()) {
            throw new BusinessError("invalid-request", 400, Map.of("fields", missing));
        }
        Payments.Upload u = payments.startProof(id, b.id(), b.mimeType(), b.size(), b.name(),
                b.alsoPays() == null ? Set.of() : Set.copyOf(b.alsoPays()));
        return new ProofUpload(u.id(), u.uploadUrl(), "PUT", u.headers(), u.expiresAt());
    }

    @PostMapping(path = "/v1/family/payments/{id}/proofs/{proofId}/send", produces = "application/json")
    FamilyPaymentDetail sendProof(@PathVariable UUID id, @PathVariable UUID proofId) {
        return view(payments.sendProof(id, proofId));
    }

    @GetMapping(path = "/v1/family/payments/{id}/proofs/{proofId}/link", produces = "application/json")
    DocumentsController.FileLink proofLink(@PathVariable UUID id, @PathVariable UUID proofId) {
        Payments.Link l = payments.proofLink(id, proofId);
        return new DocumentsController.FileLink(DocumentsController.url(l.token()), l.expiresAt());
    }

    @GetMapping(path = "/v1/family/payments/{id}/receipt", produces = "application/pdf")
    ResponseEntity<byte[]> receipt(@PathVariable UUID id) {
        Payments.File f = payments.receipt(id);
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(f.name()).build().toString())
                .header("X-Content-Type-Options", "nosniff").body(f.content());
    }

    @PostMapping(path = "/v1/family/group-accounts/{id}/acknowledge")
    ResponseEntity<Void> acknowledgeAccount(@PathVariable UUID id) {
        payments.acknowledgeAccount(id);
        return ResponseEntity.noContent().build();
    }

    private static FamilyPaymentDetail view(FamilyPayments.Detail d) {
        FamilyPayments.Account a = d.account();
        return new FamilyPaymentDetail(view(d.payment()), d.reference(), d.baseCents(), d.siblingDiscountCents(),
                a == null ? null : new PaymentAccount(a.id(), a.holder(), a.iban(), a.since(), a.changed()),
                d.proofs().stream().map(p -> new FamilyProof(p.id(), p.status(), p.sentAt(), p.sentByMe(), p.familyMessage())).toList(),
                d.receipt() == null ? null : new FamilyReceipt(d.receipt().number(), d.receipt().issuedAt()), d.canSend(),
                d.remaining() == null ? null : new FamilyPaymentsLeft(d.remaining().paymentId(), d.remaining().reference(), d.remaining().amountCents(),
                        d.remaining().payments().stream().map(l -> new FamilyPaymentLeft(l.id(), instalment(l.instalment()), l.amountCents(), l.dueDate())).toList()));
    }

    private static List<FamilyPayment> views(List<FamilyPayments.Payment> l) {
        return l.stream().map(PaymentsController::view).toList();
    }

    private static FamilyPayment view(FamilyPayments.Payment p) {
        return new FamilyPayment(p.id(), new PaymentMember(p.member().id(), p.member().name(), p.member().isMe()), p.kind(), p.title(),
                instalment(p.instalment()), p.amountCents(), p.dueDate(),
                p.status(), p.overdue(), p.sentAt(), p.paidAt(), p.activityId(), p.orderFormId(), together(p.together()));
    }

    private static FamilyInstalment instalment(Payments.Instalment i) {
        return i == null ? null : new FamilyInstalment(i.position(), i.of());
    }

    private static FamilyPaidTogether together(Payments.Together t) {
        return t == null ? null : new FamilyPaidTogether(t.paymentId(), t.reference(), t.amountCents(), t.payments());
    }
}
