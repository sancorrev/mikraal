package app.mikraal.app.bff.kraal;

import app.mikraal.app.bff.kraal.PaymentControlController.PaymentSource;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.Ledger;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Package 17. What came in and what was spent. The rules and permissions are in the module. */
@RestController("kraalLedgerController")
class LedgerController {

    record LedgerRound(UUID id, String name) {
    }

    record LedgerSource(PaymentSource source, int payments, long paidCents, long refundedCents, long otherIncomeCents, long expenseCents,
                        long resultCents) {
    }

    record LedgerMovement(UUID id, String kind, String concept, int amountCents, LocalDate date, PaymentSource source, Instant recordedAt,
                          Instant voidedAt, String voidReason) {
    }

    record LedgerView(LedgerRound round, List<LedgerRound> rounds, long familiesCents, long otherIncomeCents, long expenseCents, long refundedCents,
                      long resultCents, List<LedgerSource> sources, List<LedgerMovement> movements) {
    }

    record NewMovement(UUID id, String kind, String concept, Integer amountCents, LocalDate date, UUID sourceId) {
    }

    record MovementVoiding(String reason) {
    }

    private final Ledger ledger;

    LedgerController(Ledger ledger) {
        this.ledger = ledger;
    }

    @GetMapping(path = "/v1/kraal/ledger", produces = "application/json")
    LedgerView view(@RequestParam(required = false) UUID roundId) {
        Ledger.View v = ledger.view(roundId);
        return new LedgerView(round(v.round()), v.rounds().stream().map(LedgerController::round).toList(), v.familiesCents(), v.otherIncomeCents(),
                v.expenseCents(), v.refundedCents(), v.resultCents(), v.sources().stream().map(s -> new LedgerSource(
                        PaymentControlController.source(s.source()), s.payments(), s.paidCents(), s.refundedCents(), s.otherIncomeCents(), s.expenseCents(),
                        s.resultCents())).toList(), v.movements().stream().map(LedgerController::movement).toList());
    }

    @PostMapping(path = "/v1/kraal/ledger/movements", consumes = "application/json", produces = "application/json")
    LedgerMovement record(@RequestBody NewMovement b) {
        if (b.amountCents() == null) {
            throw new BusinessError("invalid-request", 400, Map.of("fields", List.of("amountCents")));
        }
        return movement(ledger.record(new Ledger.NewMovement(b.id(), b.kind(), b.concept(), b.amountCents(), b.date(), b.sourceId())));
    }

    @PostMapping(path = "/v1/kraal/ledger/movements/{id}/void", consumes = "application/json", produces = "application/json")
    LedgerMovement voided(@PathVariable UUID id, @RequestBody MovementVoiding b) {
        return movement(ledger.voided(id, b.reason()));
    }

    private static LedgerRound round(Ledger.Round r) {
        return new LedgerRound(r.id(), r.name());
    }

    private static LedgerMovement movement(Ledger.Movement m) {
        return new LedgerMovement(m.id(), m.kind(), m.concept(), m.amountCents(), m.date(), PaymentControlController.source(m.source()), m.recordedAt(),
                m.voidedAt(), m.voidReason());
    }
}
