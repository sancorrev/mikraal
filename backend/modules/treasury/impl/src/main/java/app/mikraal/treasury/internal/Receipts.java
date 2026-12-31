package app.mikraal.treasury.internal;

import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.files.PlainPdf;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.language.Language;
import app.mikraal.platform.language.TextCatalog;
import app.mikraal.treasury.api.Payments;
import java.sql.Timestamp;
import java.text.NumberFormat;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import tools.jackson.databind.json.JsonMapper;

/**
 * Package 13. The receipts: numbered by group and year, without gaps, and with what they say kept as it was that day. It is a
 * receipt and nothing else: it never takes the name of a tax document.
 */
class Receipts {

    /**
     * What it says, encrypted in its row.
     *
     * @param paidOn     the day the treasury checked it; if it was marked by hand, the day the money came in
     * @param method     only if it was marked by hand (package 17)
     * @param instalment which part, as «2/3»; with several, «1, 2, 3/3»
     */
    record Content(String group, String member, String title, String instalment, int baseCents, int discountCents, int amountCents,
                   String reference, LocalDate paidOn, String method) {
    }

    private static final String CATALOG = "receipt";
    /** The one that stands: of whatever paid it, by hand or with a proof, which is of the payment with the reference. */
    private static final String OF_PAYMENT = """
            from receipt r cross join (select ?::uuid as payment) p where r.by_hand_id = (select h.id from payment_by_hand_pays x
                join payment_by_hand h on h.id = x.by_hand_id where x.payment_id = p.payment and h.undone_at is null)
              or (r.by_hand_id is null and r.payment_id = (select s.payment_id from proof_pays x join proof s on s.id = x.proof_id
                where x.payment_id = p.payment and s.status = 'accepted'))""";

    private final ModuleDb db;
    private final FieldEncryption encryption;
    private final TextCatalog texts;
    private final JsonMapper json;
    private final Clock clock;

    Receipts(ModuleDb db, FieldEncryption encryption, TextCatalog texts, JsonMapper json, Clock clock) {
        this.db = db;
        this.encryption = encryption;
        this.texts = texts;
        this.json = json;
        this.clock = clock;
    }

    /**
     * Inside the payment's transaction: the counter's row stays locked until it ends, so a number is never left unused.
     *
     * @param byHand   what marked it as paid by hand, or null if it was a proof
     * @param issuedOn today, by the group's clock
     */
    UUID issue(UUID payment, UUID byHand, LocalDate issuedOn, Content c) {
        UUID tenant = CurrentContext.tenantRequired();
        int year = issuedOn.getYear();
        int number = db.jdbc().sql("""
                insert into receipt_counter (tenant_id, year, last_number) values (?, ?, 1)
                on conflict (tenant_id, year) do update set last_number = receipt_counter.last_number + 1 returning last_number""")
                .params(tenant, year).query(Integer.class).single();
        UUID id = Ids.newId();
        db.jdbc().sql("insert into receipt (id, tenant_id, payment_id, by_hand_id, year, number, content, issued_at) values (?, ?, ?, ?, ?, ?, ?, ?)")
                .params(id, tenant, payment, byHand, year, number, encryption.encrypt(tenant, json.writeValueAsString(c), location(id)),
                        Timestamp.from(clock.instant())).update();
        return id;
    }

    Optional<Payments.Receipt> of(UUID payment) {
        return db.jdbc().sql("select year, number, issued_at " + OF_PAYMENT).param(payment)
                .query((rs, n) -> new Payments.Receipt(number(rs.getInt(1), rs.getInt(2)), rs.getTimestamp(3).toInstant())).optional();
    }

    Optional<Payments.File> pdf(UUID payment, ZoneId zone, Language language) {
        record Row(UUID id, String number, byte[] content, Instant at) {
        }
        return db.jdbc().sql("select id, year, number, content, issued_at " + OF_PAYMENT).param(payment)
                .query((rs, n) -> new Row(rs.getObject(1, UUID.class), number(rs.getInt(2), rs.getInt(3)), rs.getBytes(4),
                        rs.getTimestamp(5).toInstant())).optional()
                .map(r -> new Payments.File(render(r.number(), json.readValue(encryption.decrypt(r.content(), location(r.id())), Content.class),
                        LocalDate.ofInstant(r.at(), zone), language), "application/pdf", "recibo-" + r.number() + ".pdf"));
    }

    private byte[] render(String number, Content c, LocalDate issued, Language language) {
        DateTimeFormatter date = DateTimeFormatter.ofPattern("dd/MM/yyyy");
        List<PlainPdf.Line> lines = new ArrayList<>();
        lines.add(new PlainPdf.Line("mikraal · " + text("title", language) + " " + number, true));
        lines.add(new PlainPdf.Line(c.group(), false));
        lines.add(PlainPdf.Line.BLANK);
        lines.add(field("member", c.member(), language));
        lines.add(field("concept", c.title() + (c.instalment() == null ? "" : " (" + text(c.instalment().contains(",") ? "instalments" : "instalment",
                language) + " " + c.instalment() + ")"), language));
        if (c.discountCents() > 0) {
            lines.add(field("base", money(c.baseCents(), language), language));
            lines.add(field("discount", "-" + money(c.discountCents(), language), language));
        }
        lines.add(new PlainPdf.Line(text("amount", language) + ": " + money(c.amountCents(), language), true));
        lines.add(PlainPdf.Line.BLANK);
        lines.add(field(c.method() == null ? "paidOn" : "receivedOn", date.format(c.paidOn()), language));
        lines.add(field("method", text("method." + (c.method() == null ? Payments.TRANSFER : c.method()), language), language));
        lines.add(field("reference", c.reference(), language));
        lines.add(field("issuedOn", date.format(issued), language));
        lines.add(PlainPdf.Line.BLANK);
        lines.add(new PlainPdf.Line(text("footer", language), false));
        return PlainPdf.render(text("title", language) + " " + number, lines);
    }

    private PlainPdf.Line field(String key, String value, Language language) {
        return new PlainPdf.Line(text(key, language) + ": " + value, false);
    }

    private String text(String key, Language language) {
        return texts.text(CATALOG, key, language);
    }

    private static String money(int cents, Language language) {
        NumberFormat f = NumberFormat.getNumberInstance(language.locale());
        f.setMinimumFractionDigits(2);
        return f.format(cents / 100.0) + " €";
    }

    static String number(int year, int number) {
        return String.format("%d-%04d", year, number);
    }

    static FieldEncryption.Location location(UUID id) {
        return new FieldEncryption.Location("receipt", "content", id);
    }
}
