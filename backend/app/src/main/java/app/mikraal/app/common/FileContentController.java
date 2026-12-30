package app.mikraal.app.common;

import app.mikraal.activities.api.Announcements;
import app.mikraal.groups.api.DocumentFiles;
import app.mikraal.treasury.api.PaymentFiles;
import java.nio.charset.StandardCharsets;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 05. Opens a file with a short-lived link from the operations that end in {@code /link}. No token: the link is the credential, so it is never logged and the answer is
 * never cached.
 */
@RestController
class FileContentController {

    private record Content(byte[] bytes, String mimeType, String name) {
    }

    private final DocumentFiles files;
    private final Announcements announcements;
    private final PaymentFiles payments;

    FileContentController(DocumentFiles files, Announcements announcements, PaymentFiles payments) {
        this.files = files;
        this.announcements = announcements;
        this.payments = payments;
    }

    @GetMapping(path = "/v1/files/content")
    ResponseEntity<byte[]> open(@RequestParam String token) {
        // The link says which file, not whose: an announcement's attachment (package 11), the proof of a payment (package 13)
        // or a family's document.
        Content f = announcements.open(token).map(a -> new Content(a.content(), a.mimeType(), a.name()))
                .or(() -> payments.open(token).map(p -> new Content(p.content(), p.mimeType(), p.name()))).orElseGet(() -> {
            DocumentFiles.Opened d = files.open(token);
            return new Content(d.content(), d.mimeType(), d.name());
        });
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(f.mimeType()))
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.inline().filename(f.name(), StandardCharsets.UTF_8).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "sandbox; default-src 'none'")
                .header("Referrer-Policy", "no-referrer")
                .body(f.bytes());
    }
}
