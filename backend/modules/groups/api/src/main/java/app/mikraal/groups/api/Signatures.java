package app.mikraal.groups.api;

import app.mikraal.platform.language.Language;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Package 06. Simple signature of texts to read and sign ("FirmarDocumento"): a person identified, with an active
 * session, who presses an explicit action. Public interface of the module: Activities (package 12) will use it for
 * activity authorizations instead of duplicating it.
 *
 * <p>Each signature is immutable evidence: document, version, language and SHA-256 fingerprint of the exact text
 * shown; answer; account and person who signs; member; capacity (guardian, holder, or a relative on behalf of an
 * adult member, with whether the member had confirmed it); right held; server time; app version and method. The last
 * signature of a member and type in a round is the answer that counts.
 */
public interface Signatures {

    /** How a read-and-sign type is answered. */
    String ACKNOWLEDGE = "acknowledge";
    String YES_NO = "yes-no";

    /** Answers. */
    String SIGNED = "signed";
    String YES = "yes";
    String NO = "no";

    /** Capacities, and the wordings of a text (on-behalf is both). */
    String GUARDIAN = "guardian";
    String HOLDER = "holder";
    String ON_BEHALF = "on-behalf";
    String ADULT = "adult";

    /** The exact text to show, with its fingerprint. */
    record Text(UUID documentTypeId, String name, String answerKind, UUID versionId, int version, String language,
                String wording, String text, String sha256, UUID memberId, String memberName, String memberSurnames,
                String roundName, boolean canSign, List<String> whoCanSign, Signature signature) {
    }

    /** One member to sign for. {@code answer} only and always for yes-no consents. */
    record Item(UUID id, UUID memberId, String answer) {
    }

    /** A signature of the text that was shown, for one or several members. {@code appVersion} comes from the client. */
    record NewSignatures(UUID versionId, String language, String wording, String sha256, List<Item> items, String appVersion) {
    }

    /** A signature as the family and the kraal see it (each API picks its own fields). */
    record Signature(UUID id, UUID memberId, UUID documentTypeId, UUID roundId, String roundName, int textVersion,
                     String language, String wording, String answer, String capacity, UUID signerPersonId,
                     String signerName, String signerSurnames, boolean signedByMe, Boolean authorizationConfirmed,
                     Instant signedAt) {
    }

    /** A PDF copy with the text and the evidence. The proof is the record, not the PDF. */
    record Copy(String fileName, byte[] pdf) {
    }

    /** For a guardian or the holder of the member, in the request's language or its fallback. */
    Text text(UUID documentTypeId, UUID memberId, Language language);

    /** All or nothing; each item is idempotent by its id. */
    List<Signature> sign(NewSignatures signatures);

    /** Copy for the family (whoever sees the member). */
    Copy copy(UUID signatureId);

    /** Copy for the kraal (whoever opens the member's record). Nobody in the kraal signs. */
    Copy kraalCopy(UUID signatureId);
}
