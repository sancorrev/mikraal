package app.mikraal.platform.files;

import app.mikraal.platform.errors.BusinessError;
import java.text.Normalizer;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * What every uploaded file goes through, whoever uploads it (a family's document, package 05; an announcement's
 * attachment, package 11): the accepted types and size, its real type by its content, removing what photos carry
 * inside, and a name that cannot be a path.
 */
public final class UploadedFiles {

    public static final long MAX_BYTES = 10L * 1024 * 1024;
    public static final Duration UPLOAD_VALIDITY = Duration.ofMinutes(10);
    public static final Duration LINK_VALIDITY = Duration.ofMinutes(5);
    public static final Duration UNSENT_RETENTION = Duration.ofHours(24);

    /** Ready to be encrypted and stored. */
    public record Clean(String mimeType, byte[] content) {
    }

    private UploadedFiles() {
    }

    /** What the client declares before uploading; returns the type as it is stored. */
    public static String declared(String mimeType, long size) {
        String mime = mimeType == null ? "" : mimeType.toLowerCase(Locale.ROOT).trim();
        if (!FileTypes.ALLOWED.contains(mime)) {
            throw notAllowed();
        }
        if (size > MAX_BYTES) {
            throw tooLarge();
        }
        if (size < 1) {
            throw new BusinessError("invalid-request", 400);
        }
        return mime;
    }

    /** What really arrived. Whoever calls deletes the upload if this throws. */
    public static Clean check(byte[] raw) {
        if (raw.length > MAX_BYTES) {
            throw tooLarge();
        }
        Optional<String> real = FileTypes.detect(raw);
        try {
            return new Clean(real.orElseThrow(FileTypes.Malformed::new), FileTypes.clean(raw, real.get()));
        } catch (FileTypes.Malformed e) {
            throw notAllowed();
        }
    }

    /** Last segment, without control characters or anything but letters, digits and a few signs; at most 100. */
    public static String cleanName(String name) {
        if (name == null) {
            return "document";
        }
        String n = name.replace('\\', '/');
        n = n.substring(n.lastIndexOf('/') + 1);
        n = Normalizer.normalize(n, Normalizer.Form.NFC);
        StringBuilder b = new StringBuilder();
        n.codePoints().forEach(cp -> {
            if (Character.isLetterOrDigit(cp) || cp == ' ' || cp == '.' || cp == '-' || cp == '_' || cp == '(' || cp == ')') {
                b.appendCodePoint(cp);
            } else if (!Character.isISOControl(cp)) {
                b.append('_');
            }
        });
        String r = b.toString().replaceAll("\\s+", " ").replaceAll("^[ .]+", "").trim();
        if (r.length() > 100) {
            int dot = r.lastIndexOf('.');
            String ext = dot > 0 && r.length() - dot <= 6 ? r.substring(dot) : "";
            r = r.substring(0, 100 - ext.length()) + ext;
        }
        return r.isEmpty() ? "document" : r;
    }

    private static BusinessError notAllowed() {
        return new BusinessError("file-type-not-allowed", 415, Map.of("allowed", List.of(FileTypes.PDF, FileTypes.JPEG, FileTypes.PNG)));
    }

    private static BusinessError tooLarge() {
        return new BusinessError("file-too-large", 413, Map.of("maxBytes", MAX_BYTES));
    }
}
