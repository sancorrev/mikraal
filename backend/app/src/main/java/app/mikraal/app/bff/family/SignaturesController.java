package app.mikraal.app.bff.family;

import app.mikraal.groups.api.Signatures;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.language.Language;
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
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 06. Reading and signing from the app: the exact text with its fingerprint, signing for one or several
 * children and the PDF copy. Family API types of their own: no account ids and no kraal fields. Who can sign and in
 * what capacity is decided in the groups module.
 */
@RestController
class SignaturesController {

    record NamedPerson(UUID personId, String name, String surnames) {
    }

    record FamilySignature(UUID id, UUID memberId, UUID documentTypeId, int textVersion, String language, String answer,
                           String capacity, String signedBy, boolean signedByMe, Instant signedAt, String roundName) {
    }

    record SignableText(UUID documentTypeId, String name, String answerKind, UUID versionId, int version, String language,
                        String wording, String text, String sha256, NamedPerson member, String roundName, boolean canSign,
                        List<String> whoCanSign, FamilySignature signature) {
    }

    record SignatureItem(UUID id, UUID memberId, String answer) {
    }

    record NewSignatures(UUID versionId, String language, String wording, String sha256, List<SignatureItem> items) {
    }

    record SignaturesDone(List<FamilySignature> signatures) {
    }

    private final Signatures signatures;

    SignaturesController(Signatures signatures) {
        this.signatures = signatures;
    }

    @GetMapping(path = "/v1/family/documents/{typeId}/text", produces = "application/json")
    SignableText text(@PathVariable UUID typeId, @RequestParam UUID memberId) {
        Signatures.Text t = signatures.text(typeId, memberId, Language.current());
        return new SignableText(t.documentTypeId(), t.name(), t.answerKind(), t.versionId(), t.version(), t.language(),
                t.wording(), t.text(), t.sha256(), new NamedPerson(t.memberId(), t.memberName(), t.memberSurnames()),
                t.roundName(), t.canSign(), t.whoCanSign(), signature(t.signature()));
    }

    @PostMapping(path = "/v1/family/signatures", consumes = "application/json", produces = "application/json")
    SignaturesDone sign(@RequestBody NewSignatures n, @RequestHeader(VersionFilter.HEADER) String app) {
        if (n == null || n.items() == null) {
            throw new BusinessError("invalid-request", 400);
        }
        List<Signatures.Item> items = n.items().stream()
                .map(i -> i == null ? null : new Signatures.Item(i.id(), i.memberId(), i.answer())).toList();
        return new SignaturesDone(signatures.sign(new Signatures.NewSignatures(n.versionId(), n.language(), n.wording(), n.sha256(),
                items, app)).stream().map(SignaturesController::signature).toList());
    }

    @GetMapping(path = "/v1/family/signatures/{id}/copy", produces = "application/pdf")
    ResponseEntity<byte[]> copy(@PathVariable UUID id) {
        return pdf(signatures.copy(id));
    }

    /** The PDF with the text and the evidence: never cached on the device. */
    static ResponseEntity<byte[]> pdf(Signatures.Copy c) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(c.fileName()).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(c.pdf());
    }

    static FamilySignature signature(Signatures.Signature s) {
        if (s == null) {
            return null;
        }
        String by = s.signerName() == null ? null : s.signerName() + " " + s.signerSurnames();
        return new FamilySignature(s.id(), s.memberId(), s.documentTypeId(), s.textVersion(), s.language(), s.answer(),
                s.capacity(), by, s.signedByMe(), s.signedAt(), s.roundName());
    }
}
