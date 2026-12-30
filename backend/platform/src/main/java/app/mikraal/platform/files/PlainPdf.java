package app.mikraal.platform.files;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.List;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDDocumentInformation;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;

/**
 * A PDF of plain lines, for what the backend gives to keep: the copy of a signature (package 06), a receipt (package 13).
 * It carries no personal data in its metadata.
 */
public final class PlainPdf {

    private static final float MARGIN = 56;
    private static final float SIZE = 10.5f;
    private static final float LEADING = 14.5f;

    public record Line(String text, boolean bold) {
        public static final Line BLANK = new Line("", false);
    }

    private PlainPdf() {
    }

    public static byte[] render(String title, List<Line> lines) {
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
