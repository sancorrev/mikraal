package app.mikraal.platform.files;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.errors.BusinessError;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

/** Packages 05 and 11: the checks common to a family's documents and an announcement's attachments. */
class UploadedFilesTest {

    @Test
    void only_pdf_jpeg_and_png_up_to_ten_megabytes_can_be_announced() {
        assertThat(UploadedFiles.declared(" Image/PNG ", UploadedFiles.MAX_BYTES)).isEqualTo("image/png");
        code("file-type-not-allowed", () -> UploadedFiles.declared("text/html", 10));
        code("file-type-not-allowed", () -> UploadedFiles.declared(null, 10));
        code("file-too-large", () -> UploadedFiles.declared("image/png", UploadedFiles.MAX_BYTES + 1));
        code("invalid-request", () -> UploadedFiles.declared("image/png", 0));
    }

    @Test
    void what_arrives_is_judged_by_its_content() {
        byte[] pdf = "%PDF-1.4\n%Made up\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);
        assertThat(UploadedFiles.check(pdf).mimeType()).isEqualTo("application/pdf");
        code("file-type-not-allowed", () -> UploadedFiles.check("<html></html>".getBytes(StandardCharsets.US_ASCII)));
        code("file-too-large", () -> UploadedFiles.check(new byte[(int) UploadedFiles.MAX_BYTES + 1]));
    }

    private static void code(String code, Runnable r) {
        assertThatThrownBy(r::run).isInstanceOfSatisfying(BusinessError.class, e -> assertThat(e.code()).isEqualTo(code));
    }

    @Test
    void file_names_are_cleaned_and_never_carry_a_path() {
        assertThat(UploadedFiles.cleanName("../../etc/passwd")).isEqualTo("passwd");
        assertThat(UploadedFiles.cleanName("C:\\Users\\x\\tarjeta sanitaria.JPG")).isEqualTo("tarjeta sanitaria.JPG");
        assertThat(UploadedFiles.cleanName("a\u0000b\nc<script>.pdf")).isEqualTo("abc_script_.pdf");
        assertThat(UploadedFiles.cleanName("...")).isEqualTo("document");
        assertThat(UploadedFiles.cleanName(null)).isEqualTo("document");
        assertThat(UploadedFiles.cleanName("x".repeat(300) + ".pdf")).hasSize(100).endsWith(".pdf");
    }
}
