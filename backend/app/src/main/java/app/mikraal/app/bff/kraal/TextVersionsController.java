package app.mikraal.app.bff.kraal;

import app.mikraal.groups.api.DocumentReview;
import app.mikraal.groups.api.Signatures;
import app.mikraal.platform.errors.BusinessError;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 06. Texts to read and sign in the kraal web: publishing a version per language, its history and the PDF
 * copy of a signature. Nobody in the kraal signs for a family: there is no route for it. Kraal API types of their own.
 */
@RestController
class TextVersionsController {

    record TextWordings(String language, String guardian, String adult, String onBehalf) {
    }

    record NewTextVersion(UUID id, Boolean requiresNewSignature, List<TextWordings> texts) {
    }

    record TextVersion(UUID id, UUID documentTypeId, int version, boolean requiresNewSignature, Instant publishedAt,
                       List<TextWordings> texts) {
    }

    record TextVersions(List<TextVersion> versions) {
    }

    private final DocumentReview review;
    private final Signatures signatures;

    TextVersionsController(DocumentReview review, Signatures signatures) {
        this.review = review;
        this.signatures = signatures;
    }

    @GetMapping(path = "/v1/kraal/document-types/{id}/versions", produces = "application/json")
    TextVersions versions(@PathVariable UUID id) {
        return new TextVersions(review.textVersions(id).stream().map(TextVersionsController::version).toList());
    }

    @PostMapping(path = "/v1/kraal/document-types/{id}/versions", consumes = "application/json", produces = "application/json")
    TextVersion publish(@PathVariable UUID id, @RequestBody NewTextVersion n) {
        if (n == null || n.texts() == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return version(review.publishText(id, new DocumentReview.NewText(n.id(), Boolean.TRUE.equals(n.requiresNewSignature()),
                n.texts().stream().map(t -> t == null ? null
                        : new DocumentReview.Wordings(t.language(), t.guardian(), t.adult(), t.onBehalf())).toList())));
    }

    @GetMapping(path = "/v1/kraal/signatures/{id}/copy", produces = "application/pdf")
    ResponseEntity<byte[]> copy(@PathVariable UUID id) {
        Signatures.Copy c = signatures.kraalCopy(id);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(c.fileName()).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(c.pdf());
    }

    private static TextVersion version(DocumentReview.TextVersion v) {
        return new TextVersion(v.id(), v.documentTypeId(), v.version(), v.requiresNewSignature(), v.publishedAt(),
                v.texts().stream().map(w -> new TextWordings(w.language(), w.guardian(), w.adult(), w.onBehalf())).toList());
    }
}
