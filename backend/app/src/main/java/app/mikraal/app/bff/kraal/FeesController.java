package app.mikraal.app.bff.kraal;

import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.Fees;
import app.mikraal.treasury.api.PaymentPlans;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Package 13. The payments set up for many and the plans of whoever comes in. The rules and permissions are in the module. */
@RestController
class FeesController {

    record FeeInstalment(int position, LocalDate dueDate, int amountCents) {
    }

    record Fee(UUID id, String title, int amountCents, boolean allSections, List<PaymentsController.PaymentSection> sections, String roundName,
               List<FeeInstalment> instalments, boolean siblingDiscount, String status, int members, long askedCents, long paidCents,
               Instant createdAt) {
    }

    record FeeList(List<Fee> fees) {
    }

    record NewFee(UUID id, String title, Integer amountCents, Boolean allSections, List<UUID> sectionIds, List<LocalDate> dueDates,
                  Boolean siblingDiscount) {
    }

    record FeeTerms(Integer amountCents, Boolean allSections, List<UUID> sectionIds, List<LocalDate> dueDates, Boolean siblingDiscount) {
    }

    record FeeShare(int siblings, int members, int totalCents, List<FeeInstalment> instalments) {
    }

    record FeePreview(int members, List<FeeShare> shares) {
    }

    record FeeClosing(Boolean cancelUnpaid) {
    }

    record PaymentPlanLine(UUID id, String title, PaymentsController.KraalInstalment instalment, LocalDate dueDate, int baseCents,
                           int siblingDiscountCents, int amountCents, boolean adjusted) {
    }

    record PaymentPlan(UUID id, long version, String status, PaymentsController.PayingMember member, int siblings, List<PaymentPlanLine> lines,
                       int totalCents, String adjustmentReason, Instant proposedAt) {
    }

    record PaymentPlanList(List<PaymentPlan> plans) {
    }

    record PaymentPlanLineChange(UUID id, Integer amountCents, LocalDate dueDate) {
    }

    record PaymentPlanAdjustment(Long version, String reason, List<PaymentPlanLineChange> lines) {
    }

    record PaymentPlanConfirmation(Long version) {
    }

    private final Fees fees;
    private final PaymentPlans plans;

    FeesController(Fees fees, PaymentPlans plans) {
        this.fees = fees;
        this.plans = plans;
    }

    @GetMapping(path = "/v1/kraal/fees", produces = "application/json")
    FeeList list() {
        return new FeeList(fees.list().stream().map(FeesController::view).toList());
    }

    @PostMapping(path = "/v1/kraal/fees/preview", consumes = "application/json", produces = "application/json")
    FeePreview preview(@RequestBody FeeTerms b) {
        require(b.amountCents(), b.allSections(), b.siblingDiscount());
        Fees.Preview p = fees.preview(new Fees.Terms(b.amountCents(), b.allSections(), b.sectionIds(), b.dueDates(), b.siblingDiscount()));
        return new FeePreview(p.members(), p.shares().stream()
                .map(s -> new FeeShare(s.siblings(), s.members(), s.totalCents(), instalments(s.instalments()))).toList());
    }

    @PostMapping(path = "/v1/kraal/fees", consumes = "application/json", produces = "application/json")
    Fee create(@RequestBody NewFee b) {
        require(b.amountCents(), b.allSections(), b.siblingDiscount());
        return view(fees.create(new Fees.NewFee(b.id(), b.title(), b.amountCents(), b.allSections(), b.sectionIds(), b.dueDates(),
                b.siblingDiscount())));
    }

    @PostMapping(path = "/v1/kraal/fees/{id}/close", consumes = "application/json", produces = "application/json")
    Fee close(@PathVariable UUID id, @RequestBody FeeClosing b) {
        if (b.cancelUnpaid() == null) {
            throw missing(List.of("cancelUnpaid"));
        }
        return view(fees.close(id, b.cancelUnpaid()));
    }

    @GetMapping(path = "/v1/kraal/payment-plans", produces = "application/json")
    PaymentPlanList plans() {
        return new PaymentPlanList(plans.toConfirm().stream().map(FeesController::view).toList());
    }

    @GetMapping(path = "/v1/kraal/payment-plans/{id}", produces = "application/json")
    PaymentPlan plan(@PathVariable UUID id) {
        return view(plans.detail(id));
    }

    @PutMapping(path = "/v1/kraal/payment-plans/{id}", consumes = "application/json", produces = "application/json")
    PaymentPlan adjust(@PathVariable UUID id, @RequestBody PaymentPlanAdjustment b) {
        if (b.version() == null) {
            throw missing(List.of("version"));
        }
        if (b.lines() == null || b.lines().stream().anyMatch(l -> l == null || l.amountCents() == null)) {
            throw missing(List.of("lines"));
        }
        return view(plans.adjust(id, b.version(), b.reason(),
                b.lines().stream().map(l -> new PaymentPlans.LineChange(l.id(), l.amountCents(), l.dueDate())).toList()));
    }

    @PostMapping(path = "/v1/kraal/payment-plans/{id}/confirm", consumes = "application/json", produces = "application/json")
    PaymentPlan confirm(@PathVariable UUID id, @RequestBody PaymentPlanConfirmation b) {
        if (b.version() == null) {
            throw missing(List.of("version"));
        }
        return view(plans.confirm(id, b.version()));
    }

    private static void require(Integer amountCents, Boolean allSections, Boolean siblingDiscount) {
        List<String> missing = Stream.of(amountCents == null ? "amountCents" : null, allSections == null ? "allSections" : null,
                siblingDiscount == null ? "siblingDiscount" : null).filter(Objects::nonNull).toList();
        if (!missing.isEmpty()) {
            throw missing(missing);
        }
    }

    private static BusinessError missing(List<String> fields) {
        return new BusinessError("invalid-request", 400, Map.of("fields", fields));
    }

    private static List<FeeInstalment> instalments(List<Fees.Instalment> of) {
        return of.stream().map(i -> new FeeInstalment(i.position(), i.dueDate(), i.amountCents())).toList();
    }

    private static Fee view(Fees.Fee f) {
        return new Fee(f.id(), f.title(), f.amountCents(), f.allSections(), f.sections().stream().map(PaymentsController::section).toList(),
                f.roundName(), instalments(f.instalments()),
                f.siblingDiscount(), f.status(), f.members(), f.askedCents(), f.paidCents(), f.createdAt());
    }

    private static PaymentPlan view(PaymentPlans.Plan p) {
        return new PaymentPlan(p.id(), p.version(), p.status(), PaymentsController.member(p.member()), p.siblings(),
                p.lines().stream().map(l -> new PaymentPlanLine(l.id(), l.title(), PaymentsController.instalment(l.instalment()), l.dueDate(),
                        l.baseCents(), l.siblingDiscountCents(), l.amountCents(), l.adjusted())).toList(),
                p.totalCents(), p.adjustmentReason(), p.proposedAt());
    }
}
