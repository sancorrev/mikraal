package app.mikraal.treasury.internal;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import app.mikraal.platform.personaldata.Export;
import app.mikraal.platform.personaldata.ExportScope;
import app.mikraal.platform.personaldata.PersonalDataExporter;
import app.mikraal.treasury.api.FamilyOrders;
import app.mikraal.treasury.api.FamilyPayments;
import app.mikraal.treasury.api.Payments;

/**
 * Package 14. The payments of whoever the account may pay for, with their receipts. It asks the same operations as the app;
 * the group's bank account is not the family's data and stays out.
 */
final class TreasuryExporter implements PersonalDataExporter {

    /** What a receipt weighs at most, to know whether it fits before opening it. */
    private static final long RECEIPT = 200_000;

    private final FamilyPayments payments;
    private final FamilyOrders orders;

    TreasuryExporter(FamilyPayments payments, FamilyOrders orders) {
        this.payments = payments;
        this.orders = orders;
    }

    @Override
    public String module() {
        return "treasury";
    }

    @Override
    public Set<String> sections() {
        return Set.of("payments", "payment-proofs", "orders");
    }

    @Override
    public void export(ExportScope scope, Export out) {
        List<FamilyOrders.Form> forms = orders.forms();
        for (ExportScope.Person p : scope.with("pay")) {
            FamilyPayments.Overview o = payments.overview(p.id());
            List<FamilyPayments.Payment> all = new ArrayList<>(o.toPay());
            all.addAll(o.inReview());
            o.history().forEach(r -> all.addAll(r.payments()));
            for (FamilyPayments.Payment x : all) {
                payment(p, payments.detail(x.id()), out);
            }
            forms.forEach(f -> f.members().stream().filter(m -> m.member().id().equals(p.id()) && m.order() != null)
                    .forEach(m -> m.order().lines().forEach(l -> out.add("orders").text("person", p.fullName()).text("concept", f.title())
                            .text("item", l.name()).text("size", l.size()).text("quantity", String.valueOf(l.quantity()))
                            .cents("amountCents", l.quantity() * l.priceCents()).instant("placedAt", m.order().placedAt()))));
        }
    }

    private void payment(ExportScope.Person p, FamilyPayments.Detail d, Export out) {
        FamilyPayments.Payment x = d.payment();
        out.add("payments").text("person", p.fullName()).text("concept", x.title()).cents("amountCents", x.amountCents()).date("dueDate", x.dueDate())
                .code("paymentStatus", x.status()).instant("paidAt", x.paidAt()).text("reference", d.reference())
                .text("receiptNumber", Optional.ofNullable(d.receipt()).map(Payments.Receipt::number).orElse(null));
        for (FamilyPayments.Proof f : d.proofs()) {
            out.add("payment-proofs").text("person", p.fullName()).text("concept", x.title()).code("proofStatus", f.status())
                    .instant("sentAt", f.sentAt()).text("messageFromGroup", f.familyMessage());
        }
        if (d.receipt() != null && (x.together() == null || x.together().paymentId().equals(x.id()))) {
            String name = p.fullName() + " - " + x.title() + " - " + d.receipt().number().replace('/', '-') + ".pdf";
            if (out.fits(name, RECEIPT)) {
                out.file("receipts", name, "application/pdf", payments.receipt(x.id()).content());
            }
        }
    }
}
