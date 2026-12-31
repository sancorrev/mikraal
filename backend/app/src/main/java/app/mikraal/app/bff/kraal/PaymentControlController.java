package app.mikraal.app.bff.kraal;

import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.PaymentControl;
import app.mikraal.treasury.api.Payments;
import java.nio.charset.StandardCharsets;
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

/** Package 17. Who has paid, and marking it by hand. The rules and permissions are in the module. */
@RestController("kraalPaymentControlController")
class PaymentControlController {

    record PaymentSource(UUID id, String kind, String title) {
    }

    record BoardPart(int position, LocalDate dueDate) {
    }

    record BoardPayment(UUID id, String title, int position, int amountCents, String status, boolean overdue, String byHand) {
    }

    record BoardRow(PaymentsController.PayingMember member, boolean inGroup, long askedCents, long paidCents, long leftCents, List<BoardPayment> payments) {
    }

    record PaymentBoard(List<PaymentSource> sources, PaymentSource source, List<BoardPart> parts, int people, long askedCents, long paidCents,
                        List<BoardRow> rows) {
    }

    record PaymentsByHand(UUID id, List<UUID> paymentIds, String method, LocalDate receivedOn, String note) {
    }

    record RecordedPayments(List<PaymentsController.KraalPayment> payments) {
    }

    record PaymentUndo(String reason) {
    }

    private final PaymentControl control;

    PaymentControlController(PaymentControl control) {
        this.control = control;
    }

    @GetMapping(path = "/v1/kraal/payment-board", produces = "application/json")
    PaymentBoard board(@RequestParam(required = false) UUID sourceId, @RequestParam(required = false) UUID sectionId,
                       @RequestParam(required = false) String state, @RequestParam(required = false) String search) {
        PaymentControl.Board b = RequestMemo.during(() -> control.board(new PaymentControl.Filter(sourceId, sectionId, state, search)));
        return new PaymentBoard(b.sources().stream().map(PaymentControlController::source).toList(), source(b.source()),
                b.parts().stream().map(p -> new BoardPart(p.position(), p.dueDate())).toList(), b.people(), b.askedCents(), b.paidCents(),
                b.rows().stream().map(PaymentControlController::row).toList());
    }

    @GetMapping(path = "/v1/kraal/payment-board/file", produces = "text/csv")
    ResponseEntity<byte[]> file(@RequestParam(required = false) UUID sourceId, @RequestParam(required = false) UUID sectionId,
                                @RequestParam(required = false) String state, @RequestParam(required = false) String search) {
        Payments.File f = RequestMemo.during(() -> control.file(new PaymentControl.Filter(sourceId, sectionId, state, search)));
        return ResponseEntity.ok().contentType(new MediaType("text", "csv", StandardCharsets.UTF_8)).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(f.name()).build().toString())
                .header("X-Content-Type-Options", "nosniff").body(f.content());
    }

    @PostMapping(path = "/v1/kraal/payments/by-hand", consumes = "application/json", produces = "application/json")
    RecordedPayments record(@RequestBody PaymentsByHand b) {
        if (b.paymentIds() == null || b.paymentIds().contains(null)) {
            throw new BusinessError("invalid-request", 400, Map.of("fields", List.of("paymentIds")));
        }
        return new RecordedPayments(control.record(b.id(), b.paymentIds(), new PaymentControl.Received(b.method(), b.receivedOn(), b.note())).stream()
                .map(PaymentsController::view).toList());
    }

    @PostMapping(path = "/v1/kraal/payments/{id}/undo", consumes = "application/json", produces = "application/json")
    PaymentsController.KraalPaymentDetail undo(@PathVariable UUID id, @RequestBody PaymentUndo b) {
        return PaymentsController.view(control.undo(id, b.reason()));
    }

    static PaymentSource source(PaymentControl.Source s) {
        return s == null ? null : new PaymentSource(s.id(), s.kind(), s.title());
    }

    private static BoardRow row(PaymentControl.Row r) {
        return new BoardRow(PaymentsController.member(r.member()), r.inGroup(), r.askedCents(), r.paidCents(), r.leftCents(),
                r.payments().stream().map(p -> new BoardPayment(p.id(), p.title(), p.position(), p.amountCents(), p.status(), p.overdue(), p.byHand()))
                        .toList());
    }
}
