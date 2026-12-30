package app.mikraal.groups.internal;

import app.mikraal.groups.api.Signatures;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.files.PlainPdf;
import java.text.MessageFormat;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.ResourceBundle;

/**
 * Package 06. The PDF copy of a signature, with the exact text that was signed and the evidence, for the family and
 * the group. The proof is the record, not the PDF. The labels come from the {@code i18n/signature-copy} catalog in
 * the signature's language (falling back to Spanish). The PDF carries no personal data in its metadata.
 */
class SignatureCopies {

    private final ModuleDb db;
    private final Reads reads;
    private final SignatureData signatures;

    SignatureCopies(ModuleDb db, Reads reads, SignatureData signatures) {
        this.db = db;
        this.reads = reads;
        this.signatures = signatures;
    }

    /** Inside the group's transaction. */
    Signatures.Copy copy(SignatureData.SignatureRow s) {
        ResourceBundle m = ResourceBundle.getBundle("i18n/signature-copy", Locale.forLanguageTag(s.language()));
        String group = db.jdbc().sql("select name from scout_group where id = nullif(current_setting('app.tenant_id', true), '')::uuid")
                .query(String.class).single();
        String type = db.jdbc().sql("select name from document_type where id = ?").param(s.typeId()).query(String.class).single();
        String body = signatures.wording(s.textId(), s.language(), s.wording()).orElseThrow().body();
        Reads.Person member = reads.personOrError(s.memberId());
        Reads.Person signer = reads.personOrError(s.signerPersonId());
        ZoneId zone = reads.zone();
        String at = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss").withZone(zone).format(s.signedAt())
                + " (" + zone.getId() + ") · " + DateTimeFormatter.ISO_INSTANT.format(s.signedAt());

        List<PlainPdf.Line> lines = new ArrayList<>();
        lines.add(new PlainPdf.Line("mikraal · " + m.getString("title"), true));
        lines.add(new PlainPdf.Line(group, false));
        lines.add(new PlainPdf.Line(type + " · " + MessageFormat.format(m.getString("version"), s.textVersion(), s.language()), true));
        lines.add(PlainPdf.Line.BLANK);
        for (String paragraph : body.split("\n", -1)) {
            lines.add(new PlainPdf.Line(paragraph, false));
        }
        lines.add(PlainPdf.Line.BLANK);
        lines.add(field(m, "answer", m.getString("answer." + s.answer())));
        lines.add(field(m, "member", member.name() + " " + member.surnames()));
        lines.add(field(m, "signedBy", signer.name() + " " + signer.surnames()));
        lines.add(field(m, "capacity", m.getString("capacity." + s.capacity())));
        if (s.authorizationConfirmed() != null) {
            lines.add(field(m, "authorization", m.getString(s.authorizationConfirmed() ? "authorization.yes" : "authorization.no")));
        }
        lines.add(field(m, "right", m.getString("right." + s.rightHeld())));
        lines.add(field(m, "signedAt", at));
        lines.add(field(m, "round", signatures.roundName(s.roundId())));
        lines.add(field(m, "sha256", s.sha256()));
        if (s.appVersion() != null) {
            lines.add(field(m, "app", s.appVersion()));
        }
        lines.add(field(m, "method", m.getString("method." + s.method())));
        lines.add(field(m, "id", s.id().toString()));
        lines.add(PlainPdf.Line.BLANK);
        lines.add(new PlainPdf.Line(m.getString("proof"), false));
        return new Signatures.Copy("firma-" + s.id() + ".pdf", PlainPdf.render(type, lines));
    }

    private static PlainPdf.Line field(ResourceBundle m, String key, String value) {
        return new PlainPdf.Line(m.getString(key) + ": " + (value == null ? "—" : value), false);
    }
}
