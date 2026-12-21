package app.mikraal.platform.files;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.zip.CRC32;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;

/** Real type by content and removal of the data embedded in photos (package 05). */
class FileTypesTest {

    /** Made-up coordinates written as text inside the EXIF segment, so we can look for them. */
    static final String LOCATION = "GPS 28.1234N 15.4321W";

    @Test
    void detects_the_real_type_and_not_the_name() throws Exception {
        assertThat(FileTypes.detect(jpeg(4, 3))).contains(FileTypes.JPEG);
        assertThat(FileTypes.detect(png(4, 3))).contains(FileTypes.PNG);
        assertThat(FileTypes.detect("%PDF-1.7\n%made up\n%%EOF".getBytes(StandardCharsets.US_ASCII))).contains(FileTypes.PDF);
        // A Windows executable and an ELF renamed to .pdf, HEIC and text: none is accepted.
        assertThat(FileTypes.detect(bytes("MZ\u0090\0\3\0\0\0\4\0\0\0"))).isEmpty();
        assertThat(FileTypes.detect(bytes("\u007fELF\2\1\1\0\0\0\0\0"))).isEmpty();
        assertThat(FileTypes.detect(bytes("\0\0\0\u0018ftypheic\0\0\0\0"))).isEmpty();
        assertThat(FileTypes.detect(bytes("hello, this is text"))).isEmpty();
        assertThat(FileTypes.detect(new byte[3])).isEmpty();
    }

    @Test
    void a_jpeg_loses_its_location_comments_and_appended_images_but_keeps_its_orientation() throws Exception {
        byte[] original = withExif(jpeg(40, 30), 6);
        assertThat(contains(original, LOCATION)).isTrue();
        byte[] clean = FileTypes.clean(original, FileTypes.JPEG);
        assertThat(contains(clean, LOCATION)).isFalse();
        assertThat(contains(clean, "made-up comment")).isFalse();
        assertThat(contains(clean, "SECONDARY")).isFalse();
        assertThat(contains(clean, "Exif")).isTrue(); // only the orientation
        assertThat(clean[clean.length - 2] & 0xFF).isEqualTo(0xFF);
        assertThat(clean[clean.length - 1] & 0xFF).isEqualTo(0xD9);
        BufferedImage read = ImageIO.read(new ByteArrayInputStream(clean));
        assertThat(read.getWidth()).isEqualTo(40);
        assertThat(read.getHeight()).isEqualTo(30);
        // Cleaning again changes nothing.
        assertThat(FileTypes.clean(clean, FileTypes.JPEG)).isEqualTo(clean);
    }

    @Test
    void a_png_loses_its_text_and_exif_chunks() throws Exception {
        byte[] original = withTextChunk(png(10, 10));
        assertThat(contains(original, LOCATION)).isTrue();
        byte[] clean = FileTypes.clean(original, FileTypes.PNG);
        assertThat(contains(clean, LOCATION)).isFalse();
        assertThat(ImageIO.read(new ByteArrayInputStream(clean)).getWidth()).isEqualTo(10);
    }

    @Test
    void a_truncated_image_is_rejected() throws Exception {
        byte[] j = jpeg(20, 20);
        byte[] cut = java.util.Arrays.copyOf(j, j.length / 2);
        assertThatThrownBy(() -> FileTypes.clean(cut, FileTypes.JPEG)).isInstanceOf(FileTypes.Malformed.class);
        byte[] p = png(20, 20);
        byte[] cutPng = java.util.Arrays.copyOf(p, p.length - 15);
        assertThatThrownBy(() -> FileTypes.clean(cutPng, FileTypes.PNG)).isInstanceOf(FileTypes.Malformed.class);
    }

    // --- made-up files ---

    static byte[] jpeg(int w, int h) throws Exception {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        for (int x = 0; x < w; x++) {
            for (int y = 0; y < h; y++) {
                img.setRGB(x, y, (x * 7 + y * 13) << 8);
            }
        }
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", o);
        return o.toByteArray();
    }

    static byte[] png(int w, int h) throws Exception {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB), "png", o);
        return o.toByteArray();
    }

    /**
     * Inserts after SOI an EXIF segment with the orientation and a made-up location string, a comment, and appends
     * a secondary image after EOI, as phones do.
     */
    public static byte[] withExif(byte[] jpeg, int orientation) {
        byte[] gps = LOCATION.getBytes(StandardCharsets.US_ASCII);
        ByteArrayOutputStream tiff = new ByteArrayOutputStream();
        tiff.writeBytes(new byte[] {'I', 'I', 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0,
            (byte) orientation, 0, 0, 0, 0, 0, 0, 0});
        tiff.writeBytes(gps);
        byte[] t = tiff.toByteArray();
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        o.write(0xFF);
        o.write(0xD8);
        int len = 2 + 6 + t.length;
        o.writeBytes(new byte[] {(byte) 0xFF, (byte) 0xE1, (byte) (len >> 8), (byte) len});
        o.writeBytes("Exif\0\0".getBytes(StandardCharsets.US_ASCII));
        o.writeBytes(t);
        byte[] com = "made-up comment".getBytes(StandardCharsets.US_ASCII);
        o.writeBytes(new byte[] {(byte) 0xFF, (byte) 0xFE, 0, (byte) (com.length + 2)});
        o.writeBytes(com);
        o.write(jpeg, 2, jpeg.length - 2);
        o.writeBytes(("SECONDARY" + LOCATION).getBytes(StandardCharsets.US_ASCII));
        return o.toByteArray();
    }

    static byte[] withTextChunk(byte[] png) {
        byte[] data = ("Comment\0" + LOCATION).getBytes(StandardCharsets.ISO_8859_1);
        ByteArrayOutputStream chunk = new ByteArrayOutputStream();
        chunk.writeBytes(new byte[] {0, 0, 0, (byte) data.length});
        byte[] typeAndData = new byte[4 + data.length];
        System.arraycopy("tEXt".getBytes(StandardCharsets.US_ASCII), 0, typeAndData, 0, 4);
        System.arraycopy(data, 0, typeAndData, 4, data.length);
        chunk.writeBytes(typeAndData);
        CRC32 crc = new CRC32();
        crc.update(typeAndData);
        long c = crc.getValue();
        chunk.writeBytes(new byte[] {(byte) (c >> 24), (byte) (c >> 16), (byte) (c >> 8), (byte) c});
        // After IHDR (8 + 25 bytes).
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        o.write(png, 0, 33);
        o.writeBytes(chunk.toByteArray());
        o.write(png, 33, png.length - 33);
        return o.toByteArray();
    }

    static boolean contains(byte[] haystack, String needle) {
        return new String(haystack, StandardCharsets.ISO_8859_1).contains(needle);
    }

    static byte[] bytes(String s) {
        return s.getBytes(StandardCharsets.ISO_8859_1);
    }
}
