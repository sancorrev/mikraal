package app.mikraal.treasury.internal;

import app.mikraal.groups.api.BillableMembers;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.files.FileStore;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.seed.Seed;
import app.mikraal.platform.seed.Seeder;
import app.mikraal.treasury.api.Payments;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Package 13. In each group: its account, the sibling discount, a fee in parts, a plan to confirm and payments in each state,
 * with a proof and a receipt. The tables are written directly: nothing is published, so nobody is told.
 */
@Component
@Profile("local")
class TreasurySeeder implements Seeder {

    private final ModuleDb db;
    private final FileStore store;
    private final FieldEncryption encryption;
    private final Receipts receipts;
    private final BillableMembers groups;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    TreasurySeeder(@Qualifier("treasuryDb") ModuleDb db, FileStore store, FieldEncryption encryption, Receipts receipts, BillableMembers groups,
                   Clock clock) {
        this.db = db;
        this.store = store;
        this.encryption = encryption;
        this.receipts = receipts;
        this.groups = groups;
        this.clock = clock;
    }

    @Override
    public int order() {
        return 40;
    }

    @Override
    public void seed(Seed seed) {
        Map<String, UUID> accounts = new HashMap<>();
        seed.list("accounts").forEach(a -> accounts.put(a.text("key"), a.id("id")));
        for (Seed.Node g : seed.list("groups")) {
            if (g.has("treasury")) {
                CurrentContext.with(Context.system(g.id("id")), () -> db.tx().inGroup(() -> group(g, g.node("treasury"), accounts)));
            }
        }
    }

    private Timestamp now() {
        return Timestamp.from(clock.instant());
    }

    private void group(Seed.Node g, Seed.Node t, Map<String, UUID> accounts) {
        UUID tenant = g.id("id");
        UUID by = accounts.get(t.text("author"));
        Seed.Node account = t.node("account");
        int created = db.jdbc().sql("""
                insert into group_account (id, tenant_id, holder, iban, created_by_account_id, valid_from) values (?, ?, ?, ?, ?, ?)
                on conflict do nothing""").params(account.id("id"), tenant, account.text("holder"), account.text("iban"), by, now()).update();
        if (created == 0) {
            return; // Already loaded: whatever was done since then stays.
        }
        db.jdbc().sql("insert into group_account_acknowledgement (tenant_id, group_account_id, account_id, acknowledged_at) values (?, ?, ?, ?)")
                .params(tenant, account.id("id"), accounts.get(account.text("acknowledged_by")), now()).update();
        Seed.Node discount = t.node("sibling_discount");
        db.jdbc().sql("""
                insert into sibling_discount (id, tenant_id, two_percent, three_or_more_percent, created_by_account_id, valid_from)
                values (?, ?, ?, ?, ?, ?)""").params(discount.id("id"), tenant, Integer.valueOf(discount.text("two")),
                Integer.valueOf(discount.text("three_or_more")), by, now()).update();

        Map<String, UUID> people = new HashMap<>();
        g.list("people").forEach(p -> people.put(p.text("key"), p.id("id")));
        UUID round = groups.openRound().orElseThrow().id();
        Seed.Node fee = t.node("fee");
        List<LocalDate> days = fee.texts("due_dates").stream().map(LocalDate::parse).toList();
        int total = Integer.parseInt(fee.text("amount_cents"));
        db.jdbc().sql("""
                insert into fee (id, tenant_id, round_id, title, amount_cents, all_sections, section_ids, sibling_discount, status,
                  created_by_account_id, created_at) values (?, ?, ?, ?, ?, true, '{}', true, 'active', ?, ?)""")
                .params(fee.id("id"), tenant, round, fee.text("title"), total, by, now()).update();
        for (int i = 0; i < days.size(); i++) {
            db.jdbc().sql("insert into fee_instalment (tenant_id, fee_id, position, due_date) values (?, ?, ?, ?)")
                    .params(tenant, fee.id("id"), i + 1, days.get(i)).update();
        }

        Seed.Node plan = t.node("plan");
        db.jdbc().sql("insert into payment_plan (id, tenant_id, member_id, round_id, status, created_at, updated_at) values (?, ?, ?, ?, 'proposed', ?, ?)")
                .params(plan.id("id"), tenant, people.get(plan.text("member")), round, now(), now()).update();
        List<FeeCalculator.Part> full = FeeCalculator.parts(total, 0, days.size());
        for (int i = 0; i < days.size(); i++) {
            db.jdbc().sql("""
                    insert into payment_plan_line (id, tenant_id, plan_id, fee_id, fee_position, due_date, base_cents, discount_cents, amount_cents)
                    values (?, ?, ?, ?, ?, ?, ?, 0, ?)""").params(Ids.newId(), tenant, plan.id("id"), fee.id("id"), i + 1, days.get(i),
                    full.get(i).baseCents(), full.get(i).amountCents()).update();
        }
        for (Seed.Node p : t.list("payments")) {
            payment(g, t, p, round, people, accounts, by, days);
        }
        orders(tenant, t.node("order_form"), round, people, accounts, by);
        for (Seed.Node m : t.list("movements")) {
            db.jdbc().sql("""
                    insert into movement (id, tenant_id, round_id, kind, concept, amount_cents, occurred_on, recorded_by_account_id, recorded_at)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?)""").params(m.id("id"), tenant, round, m.text("kind"), m.text("concept"),
                    Integer.valueOf(m.text("amount_cents")), LocalDate.parse(m.text("date")), by, now()).update();
        }
    }

    /** Package 15. An open form, and somebody who ordered from it and has not paid. */
    private void orders(UUID tenant, Seed.Node f, UUID round, Map<String, UUID> people, Map<String, UUID> accounts, UUID by) {
        UUID form = f.id("id");
        LocalDate payBy = LocalDate.parse(f.text("pay_by"));
        db.jdbc().sql("""
                insert into order_form (id, tenant_id, round_id, title, all_sections, section_ids, order_by, pay_by, status, created_by_account_id,
                  created_at, updated_at) values (?, ?, ?, ?, true, '{}', ?, ?, 'active', ?, ?, ?)""")
                .params(form, tenant, round, f.text("title"), LocalDate.parse(f.text("order_by")), payBy, by, now(), now()).update();
        List<Seed.Node> items = f.list("items");
        for (int i = 0; i < items.size(); i++) {
            Seed.Node item = items.get(i);
            db.jdbc().sql("insert into order_form_item (id, tenant_id, form_id, position, name, price_cents, sizes) values (?, ?, ?, ?, ?, ?, ?)")
                    .params(item.id("id"), tenant, form, i + 1, item.text("name"), Integer.valueOf(item.text("price_cents")),
                            item.has("sizes") ? item.texts("sizes").toArray(String[]::new) : new String[0]).update();
        }
        Seed.Node o = f.node("order");
        UUID order = o.id("id");
        UUID member = people.get(o.text("member"));
        UUID sender = accounts.get(o.text("account"));
        Seed.Node first = items.getFirst();
        int cents = Integer.parseInt(first.text("price_cents"));
        db.jdbc().sql("""
                insert into member_order (id, tenant_id, form_id, member_id, status, total_cents, placed_by_account_id, placed_at, updated_at)
                values (?, ?, ?, ?, 'placed', ?, ?, ?, ?)""").params(order, tenant, form, member, cents, sender, now(), now()).update();
        db.jdbc().sql("""
                insert into member_order_line (tenant_id, order_id, position, item_id, name, size, quantity, price_cents)
                values (?, ?, 1, ?, ?, ?, 1, ?)""").params(tenant, order, first.id("id"), first.text("name"), o.text("size"), cents).update();
        db.jdbc().sql("""
                insert into payment (id, tenant_id, member_id, round_id, kind, order_id, title, base_cents, discount_cents, amount_cents, due_date,
                  reference, method, status, created_by_account_id, created_at, updated_at)
                values (?, ?, ?, ?, 'order', ?, ?, ?, 0, ?, ?, ?, 'transfer', 'pending', ?, ?, ?)""")
                .params(o.id("payment"), tenant, member, round, order, f.text("title"), cents, cents, payBy,
                        PaymentReference.create(f.text("title"), payBy.getYear(), random), sender, now(), now()).update();
        step(tenant, o.id("payment"), null, Payments.PENDING, "family", sender);
    }

    private void payment(Seed.Node g, Seed.Node t, Seed.Node p, UUID round, Map<String, UUID> people, Map<String, UUID> accounts, UUID by,
                         List<LocalDate> days) {
        UUID tenant = g.id("id");
        UUID id = p.id("id");
        boolean part = p.has("position");
        int position = part ? Integer.parseInt(p.text("position")) : 0;
        Seed.Node fee = t.node("fee");
        String title = part ? fee.text("title") : p.text("title");
        LocalDate due = part ? days.get(position - 1) : LocalDate.parse(p.text("due_date"));
        FeeCalculator.Part money = part
                ? FeeCalculator.parts(Integer.parseInt(fee.text("amount_cents")), p.has("discount_percent") ? Integer.parseInt(p.text("discount_percent")) : 0,
                        days.size()).get(position - 1)
                : FeeCalculator.parts(Integer.parseInt(p.text("amount_cents")), 0, 1).getFirst();
        String status = p.text("status");
        boolean paid = Payments.PAID.equals(status);
        String reference = PaymentReference.create(title, due.getYear(), random);
        db.jdbc().sql("""
                insert into payment (id, tenant_id, member_id, round_id, kind, fee_id, fee_position, title, base_cents, discount_cents, amount_cents,
                  due_date, reference, method, status, verified_cents, paid_at, created_by_account_id, created_at, updated_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'transfer', ?, ?, ?, ?, ?, ?)""")
                .params(id, tenant, people.get(p.text("member")), round, part ? Payments.FEE : Payments.INDIVIDUAL, part ? fee.id("id") : null,
                        part ? position : null, title, money.baseCents(), money.discountCents(), money.amountCents(), due, reference, status,
                        paid ? money.amountCents() : null, paid ? now() : null, by, now(), now()).update();
        step(tenant, id, null, Payments.PENDING, "kraal", by);
        if (p.has("paid_with")) {
            db.jdbc().sql("insert into proof_also_pays (tenant_id, proof_id, payment_id) values (?, ?, ?)")
                    .params(tenant, p.node("paid_with").id("id"), id).update();
            step(tenant, id, Payments.PENDING, Payments.IN_REVIEW, "family", accounts.get(p.node("paid_with").text("sender")));
        }
        if (p.has("by_hand")) {
            byHand(g, p, by, title, money, reference);
        }
        if (!p.has("proof")) {
            return;
        }
        UUID proof = p.node("proof").id("id");
        String sender = p.node("proof").text("sender");
        byte[] pdf = "%PDF-1.4\n%Justificante inventado\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);
        store.save(ProofFiles.storedKey(proof), encryption.encryptBytes(tenant, pdf, ProofFiles.location(proof)), "application/octet-stream");
        db.jdbc().sql("""
                insert into proof (id, tenant_id, payment_id, account_id, person_id, status, declared_mime, declared_size, name, mime_type, size,
                  created_at, sent_at, reviewed_by_account_id, reviewed_at)
                values (?, ?, ?, ?, ?, ?, 'application/pdf', ?, 'justificante.pdf', 'application/pdf', ?, ?, ?, ?, ?)""")
                .params(proof, tenant, id, accounts.get(sender), people.get(sender), paid ? ProofFiles.ACCEPTED : ProofFiles.SENT, pdf.length, pdf.length,
                        now(), now(), paid ? by : null, paid ? now() : null).update();
        step(tenant, id, Payments.PENDING, Payments.IN_REVIEW, "family", accounts.get(sender));
        if (paid) {
            step(tenant, id, Payments.IN_REVIEW, Payments.PAID, "kraal", by);
            receipts.issue(id, null, LocalDate.now(clock), new Receipts.Content(g.text("name"), nameOf(g, p), title,
                    part ? position + "/" + days.size() : null, money.baseCents(), money.discountCents(), money.amountCents(), reference,
                    LocalDate.now(clock), null));
            if (p.has("refund")) {
                db.jdbc().sql("insert into refund (payment_id, tenant_id, reason, due_since) values (?, ?, ?, ?)")
                        .params(id, tenant, p.text("refund"), now()).update();
            }
        }
    }

    /** Package 17. Without a proof, today. */
    private void byHand(Seed.Node g, Seed.Node p, UUID by, String title, FeeCalculator.Part money, String reference) {
        UUID tenant = g.id("id");
        UUID id = p.id("id");
        Seed.Node how = p.node("by_hand");
        LocalDate today = LocalDate.now(clock);
        db.jdbc().sql("""
                insert into payment_by_hand (id, tenant_id, batch_id, payment_id, method, received_on, recorded_by_account_id, recorded_at)
                values (?, ?, ?, ?, ?, ?, ?, ?)""").params(how.id("id"), tenant, how.id("id"), id, how.text("method"), today, by, now()).update();
        db.jdbc().sql("insert into payment_by_hand_pays (tenant_id, by_hand_id, payment_id) values (?, ?, ?)").params(tenant, how.id("id"), id).update();
        step(tenant, id, Payments.PENDING, Payments.PAID, "kraal", by);
        receipts.issue(id, how.id("id"), today, new Receipts.Content(g.text("name"), nameOf(g, p), title, null, money.baseCents(), money.discountCents(),
                money.amountCents(), reference, today, how.text("method")));
    }

    private static String nameOf(Seed.Node g, Seed.Node payment) {
        Seed.Node member = g.list("people").stream().filter(x -> x.text("key").equals(payment.text("member"))).findFirst().orElseThrow();
        return member.text("name") + " " + member.text("surnames");
    }

    private void step(UUID tenant, UUID payment, String from, String to, String actor, UUID account) {
        db.jdbc().sql("""
                insert into payment_transition (id, tenant_id, payment_id, from_status, to_status, actor, actor_account_id, occurred_at)
                values (?, ?, ?, ?, ?, ?, ?, ?)""").params(Ids.newId(), tenant, payment, from, to, actor, account, now()).update();
    }
}
