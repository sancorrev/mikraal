package app.mikraal.groups.internal;

import app.mikraal.groups.api.Signatures;
import app.mikraal.platform.db.ModuleDb;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.text.MessageFormat;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.ResourceBundle;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDDocumentInformation;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;

/**
 * Package 06. The PDF copy of a signature, with the exact text that was signed and the evidence, for the family and
 * the group. The proof is the record, not the PDF. The labels come from the {@code i18n/signature-copy} catalog in
 * the signature's language (falling back to Spanish). The PDF carries no personal data in its metadata.
 */
class SignatureCopies {

    private static final float MARGIN = 56;
    private static final float SIZE = 10.5f;
    private static final float LEADING = 14.5f;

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

        List<Line> lines = new ArrayList<>();
        lines.add(new Line("mikraal · " + m.getString("title"), true));
        lines.add(new Line(group, false));
        lines.add(new Line(type + " · " + MessageFormat.format(m.getString("version"), s.textVersion(), s.language()), true));
        lines.add(Line.BLANK);
        for (String paragraph : body.split("\n", -1)) {
            lines.add(new Line(paragraph, false));
        }
        lines.add(Line.BLANK);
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
        lines.add(Line.BLANK);
        lines.add(new Line(m.getString("proof"), false));
        return new Signatures.Copy("firma-" + s.id() + ".pdf", render(type, lines));
    }

    private record Line(String text, boolean bold) {
        static final Line BLANK = new Line("", false);
    }

    private static Line field(ResourceBundle m, String key, String value) {
        return new Line(m.getString(key) + ": " + (value == null ? "—" : value), false);
    }

    static byte[] render(String title, List<Line> lines) {
        PDType1Font regular = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
        PDType1Font bold = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDDocumentInformation info = new PDDocumentInformation();
            info.setTitle(safe(regular, title));
            info.setProducer("mikraal");
            doc.setDocumentInformation(info);
            float width = PDRectangle.A4.getWidth() - 2 * MARGIN;
            PDPageContentStream page = null;
            float y = 0;
            for (Line line : lines) {
                PDType1Font font = line.bold() ? bold : regular;
                for (String wrapped : wrap(font, safe(font, line.text()), width)) {
                    if (page == null || y < MARGIN) {
                        if (page != null) {
                            page.endText();
                            page.close();
                        }
                        PDPage p = new PDPage(PDRectangle.A4);
                        doc.addPage(p);
                        page = new PDPageContentStream(doc, p);
                        page.beginText();
                        y = PDRectangle.A4.getHeight() - MARGIN;
                        page.newLineAtOffset(MARGIN, y);
                    }
                    page.setFont(font, SIZE);
                    page.showText(wrapped);
                    page.newLineAtOffset(0, -LEADING);
                    y -= LEADING;
                }
            }
            if (page != null) {
                page.endText();
                page.close();
            }
            doc.save(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Lines that fit the width, cut at spaces (a word longer than the line is cut where it must). */
    private static List<String> wrap(PDType1Font font, String text, float width) throws IOException {
        List<String> r = new ArrayList<>();
        if (text.isEmpty()) {
            r.add("");
            return r;
        }
        StringBuilder current = new StringBuilder();
        for (String word : text.split(" ")) {
            String candidate = current.isEmpty() ? word : current + " " + word;
            if (width(font, candidate) <= width) {
                current.setLength(0);
                current.append(candidate);
                continue;
            }
            if (!current.isEmpty()) {
                r.add(current.toString());
                current.setLength(0);
            }
            String rest = word;
            while (width(font, rest) > width) {
                int cut = rest.length() - 1;
                while (cut > 1 && width(font, rest.substring(0, cut)) > width) {
                    cut--;
                }
                r.add(rest.substring(0, cut));
                rest = rest.substring(cut);
            }
            current.append(rest);
        }
        r.add(current.toString());
        return r;
    }

    private static float width(PDType1Font font, String s) throws IOException {
        return font.getStringWidth(s) / 1000 * SIZE;
    }

    /** The standard fonts only encode WinAnsi (enough for Spanish, Catalan and Basque); anything else becomes "?". */
    static String safe(PDType1Font font, String text) {
        StringBuilder r = new StringBuilder();
        text.replace("\t", "    ").codePoints().forEach(cp -> {
            String c = new String(Character.toChars(cp));
            try {
                font.encode(c);
                r.append(c);
            } catch (IOException | IllegalArgumentException e) {
                r.append('?');
            }
        });
        return r.toString();
    }
}
