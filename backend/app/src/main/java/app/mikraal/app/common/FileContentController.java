package app.mikraal.app.common;

import app.mikraal.groups.api.DocumentFiles;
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
 * Package 05. Opens a file with a short-lived link from {@code /v1/family/files/{id}/link} or
 * {@code /v1/kraal/files/{id}/link}. No token: the link is the credential, so it is never logged and the answer is
 * never cached.
 */
@RestController
class FileContentController {

    private final DocumentFiles files;

    FileContentController(DocumentFiles files) {
        this.files = files;
    }

    @GetMapping(path = "/v1/files/content")
    ResponseEntity<byte[]> open(@RequestParam String token) {
        DocumentFiles.Opened f = files.open(token);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(f.mimeType()))
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.inline().filename(f.name(), StandardCharsets.UTF_8).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "sandbox; default-src 'none'")
                .header("Referrer-Policy", "no-referrer")
                .body(f.content());
    }
}
