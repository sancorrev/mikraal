package app.mikraal.platform.files;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Optional;
import java.util.Set;

/**
 * The real type of an uploaded file, by its content and never by its name or the type the client declared, and
 * the removal of the data embedded in photos (location, camera, dates, comments, thumbnails and secondary images).
 * Only PDF, JPEG and PNG are accepted (S9, S54). No domain logic.
 */
public final class FileTypes {

    public static final String PDF = "application/pdf";
    public static final String JPEG = "image/jpeg";
    public static final String PNG = "image/png";
    public static final Set<String> ALLOWED = java.util.Collections.unmodifiableSet(new java.util.HashSet<>(java.util.List.of(PDF, JPEG, PNG)));

    private static final byte[] PNG_SIGNATURE = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};
    /** PNG chunks kept: the critical ones and those that only describe how to paint the image. */
    private static final Set<String> PNG_KEPT = Set.of("IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB",
            "iCCP", "sBIT", "pHYs", "bKGD");

    private FileTypes() {
    }

    /** Thrown when the content does not have the structure of its type. */
    public static class Malformed extends RuntimeException {
        public Malformed() {
            super("Malformed file", null, false, false);
        }
    }

    /** The real type of the content, if it is one of the accepted ones. */
    public static Optional<String> detect(byte[] b) {
        if (b == null || b.length < 8) {
            return Optional.empty();
        }
        if ((b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return Optional.of(JPEG);
        }
        if (Arrays.equals(Arrays.copyOf(b, 8), PNG_SIGNATURE)) {
            return Optional.of(PNG);
        }
        if (new String(b, 0, 5, StandardCharsets.US_ASCII).equals("%PDF-")) {
            return Optional.of(PDF);
        }
        return Optional.empty();
    }

    /**
     * Content without embedded data. A JPEG keeps only its orientation, so it is not shown rotated. A PDF is
     * returned as it is (S54).
     */
    public static byte[] clean(byte[] content, String mimeType) {
        return switch (mimeType) {
            case JPEG -> cleanJpeg(content);
            case PNG -> cleanPng(content);
            case PDF -> content;
            default -> throw new Malformed();
        };
    }

    // --- JPEG ---

    private static byte[] cleanJpeg(byte[] d) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream(d.length);
            out.write(0xFF);
            out.write(0xD8);
            int orientation = 1;
            boolean orientationWritten = false;
            int pos = 2;
            while (true) {
                if (pos >= d.length || (d[pos] & 0xFF) != 0xFF) {
                    throw new Malformed();
                }
                while (pos + 1 < d.length && (d[pos + 1] & 0xFF) == 0xFF) {
                    pos++; // fill bytes
                }
                int marker = d[pos + 1] & 0xFF;
                if (marker == 0xD9) { // EOI: whatever comes after (secondary images, appended data) is dropped
                    out.write(0xFF);
                    out.write(0xD9);
                    return out.toByteArray();
                }
                if ((marker >= 0xD0 && marker <= 0xD7) || marker == 0x01) {
                    out.write(d, pos, 2);
                    pos += 2;
                    continue;
                }
                int len = u16(d, pos + 2);
                if (len < 2 || pos + 2 + len > d.length) {
                    throw new Malformed();
                }
                int segStart = pos;
                int dataStart = pos + 4;
                pos += 2 + len;
                if (marker == 0xE1) { // APP1: EXIF or XMP. Only the orientation survives.
                    orientation = Math.max(orientation, exifOrientation(d, dataStart, len - 2));
                    continue;
                }
                boolean keep = marker == 0xE0 // JFIF
                        || marker == 0xEE // Adobe (colour transform)
                        || (marker == 0xE2 && startsWith(d, dataStart, "ICC_PROFILE\0"))
                        || (marker < 0xE0 && marker != 0xFE); // tables, frames, scans; not comments
                if (!keep) {
                    continue;
                }
                if (!orientationWritten && marker != 0xE0 && orientation > 1 && orientation <= 8) {
                    out.writeBytes(orientationApp1(orientation));
                    orientationWritten = true;
                }
                out.write(d, segStart, 2 + len);
                if (marker == 0xDA) { // SOS: copy the entropy-coded data up to the next marker
                    int i = pos;
                    while (i + 1 < d.length) {
                        if ((d[i] & 0xFF) == 0xFF) {
                            int next = d[i + 1] & 0xFF;
                            if (next != 0x00 && !(next >= 0xD0 && next <= 0xD7) && next != 0xFF) {
                                break;
                            }
                        }
                        i++;
                    }
                    if (i + 1 >= d.length) {
                        throw new Malformed();
                    }
                    out.write(d, pos, i - pos);
                    pos = i;
                }
            }
        } catch (ArrayIndexOutOfBoundsException e) {
            throw new Malformed();
        }
    }

    /** Orientation (tag 0x0112) of IFD0, or 1. */
    private static int exifOrientation(byte[] d, int start, int len) {
        if (len < 14 || !startsWith(d, start, "Exif\0\0")) {
            return 1;
        }
        int t = start + 6;
        int end = start + len;
        boolean little = d[t] == 'I' && d[t + 1] == 'I';
        if (!little && !(d[t] == 'M' && d[t + 1] == 'M')) {
            return 1;
        }
        long ifd = read32(d, t + 4, little);
        if (ifd < 8 || t + ifd + 2 > end) {
            return 1;
        }
        int p = (int) (t + ifd);
        int count = read16(d, p, little);
        for (int i = 0; i < count; i++) {
            int e = p + 2 + i * 12;
            if (e + 12 > end) {
                return 1;
            }
            if (read16(d, e, little) == 0x0112) {
                int v = read16(d, e + 8, little);
                return v >= 1 && v <= 8 ? v : 1;
            }
        }
        return 1;
    }

    /** A minimal EXIF segment with only the orientation. */
    private static byte[] orientationApp1(int orientation) {
        byte[] tiff = {
            'M', 'M', 0, 42, 0, 0, 0, 8, // header, IFD0 at 8
            0, 1, // one entry
            0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, (byte) orientation, 0, 0, // orientation, SHORT, 1
            0, 0, 0, 0 // no next IFD
        };
        byte[] exif = "Exif\0\0".getBytes(StandardCharsets.US_ASCII);
        int len = 2 + exif.length + tiff.length;
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        o.write(0xFF);
        o.write(0xE1);
        o.write(len >> 8);
        o.write(len & 0xFF);
        o.writeBytes(exif);
        o.writeBytes(tiff);
        return o.toByteArray();
    }

    // --- PNG ---

    private static byte[] cleanPng(byte[] d) {
        ByteArrayOutputStream out = new ByteArrayOutputStream(d.length);
        out.write(d, 0, 8);
        int pos = 8;
        while (true) {
            if (pos + 12 > d.length) {
                throw new Malformed();
            }
            long len = read32(d, pos, false);
            if (len > d.length - pos - 12) {
                throw new Malformed();
            }
            String type = new String(d, pos + 4, 4, StandardCharsets.US_ASCII);
            int total = (int) len + 12;
            if (PNG_KEPT.contains(type)) {
                out.write(d, pos, total);
            }
            pos += total;
            if (type.equals("IEND")) {
                return out.toByteArray(); // anything appended after the end is dropped
            }
        }
    }

    // --- helpers ---

    private static boolean startsWith(byte[] d, int at, String prefix) {
        byte[] p = prefix.getBytes(StandardCharsets.US_ASCII);
        if (at + p.length > d.length) {
            return false;
        }
        for (int i = 0; i < p.length; i++) {
            if (d[at + i] != p[i]) {
                return false;
            }
        }
        return true;
    }

    private static int u16(byte[] d, int at) {
        return ((d[at] & 0xFF) << 8) | (d[at + 1] & 0xFF);
    }

    private static int read16(byte[] d, int at, boolean little) {
        return little ? ((d[at + 1] & 0xFF) << 8) | (d[at] & 0xFF) : u16(d, at);
    }

    private static long read32(byte[] d, int at, boolean little) {
        long v = 0;
        for (int i = 0; i < 4; i++) {
            int b = d[little ? at + 3 - i : at + i] & 0xFF;
            v = (v << 8) | b;
        }
        return v;
    }
}
