package app.mikraal.groups.internal;

import app.mikraal.access.api.Relations;
import app.mikraal.groups.api.Documents;
import app.mikraal.groups.api.Signatures;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.language.Language;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.regex.Pattern;

/**
 * Package 06. Simple signature: a person identified, with an active session, who presses an explicit action. Who
 * signs and in what capacity is decided here, by the server's clock, and every decision about rights goes to
 * {@link app.mikraal.access.api.Permissions} through {@link DocumentAccess}:
 * <ul>
 *   <li>For a minor, a guardian with the {@code sign} right (one is enough, D5): capacity {@code guardian}.</li>
 *   <li>For an adult member, the member as holder ({@code holder}) or a relative with {@code sign} on their behalf
 *   ({@code on-behalf}, recording whether the member had confirmed their family's rights, D2). Once the member
 *   answered in the round, a relative cannot change the answer.</li>
 * </ul>
 * The last signature of a member and type in the round counts; earlier ones are kept. Nobody in the kraal signs: there
 * is no kraal operation that signs.
 */
class SignaturesJdbc implements Signatures {

    private static final Pattern SHA256 = Pattern.compile("^[0-9a-f]{64}$");
    private static final int MAX_ITEMS = 10;

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final DocumentData data;
    private final DocumentAccess access;
    private final SignatureData signatures;
    private final SignatureCopies copies;

    SignaturesJdbc(ModuleDb db, Outbox outbox, Reads reads, DocumentData data, DocumentAccess access, SignatureData signatures,
                   SignatureCopies copies) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.data = data;
        this.access = access;
        this.signatures = signatures;
        this.copies = copies;
    }

    /** What is signed: a read-and-sign type and the version of its text that is read now. */
    private record Signable(Documents.TypeInfo type, SignatureData.Head head) {
    }

    /** A signable type for the member: read-and-sign, with a published text, that applies or was requested. */
    private record Context(Documents.TypeInfo type, SignatureData.Head head, DocumentData.Membership membership,
                           UUID familyPerson, String capacity) {
    }

    @Override
    public Text text(UUID typeId, UUID memberId, Language language) {
        return text(() -> document(typeId), memberId, language,
                account -> access.canSee(account, memberId) || access.can(account, Relations.CAN_SIGN, memberId));
    }

    /** Package 12: the version of its authorization that an activity has now, for whoever follows the member's activities. */
    Text authorization(UUID activityId, UUID versionId, UUID memberId, Language language) {
        return text(() -> authorization(activityId, versionId), memberId, language,
                account -> access.can(account, Relations.FOLLOW_ACTIVITIES, memberId));
    }

    private Text text(Supplier<Signable> what, UUID memberId, Language language, Predicate<UUID> sees) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            Context c = context(account, me, what, memberId, null);
            if (!sees.test(account)) {
                throw new BusinessError("missing-right", 403, Map.of("right", "view"));
            }
            UUID typeId = c.type().id();
            String wording = wordingFor(c.capacity());
            SignatureData.WordingRow w = served(c.head().textId(), language, wording).orElseThrow(Reads::notFound);
            Reads.Person member = reads.personOrError(memberId);
            SignatureData.SignatureRow counting = SignatureData.counting(signatures.signatures(memberId, typeId),
                    c.type().validity(), c.membership().roundId(), c.head()).orElse(null);
            return new Text(typeId, c.type().name(), c.type().answerKind(), c.head().textId(), c.head().version(), w.language(),
                    w.wording(), w.body(), w.sha256(), memberId, member.name(), member.surnames(),
                    signatures.roundName(c.membership().roundId()), access.can(account, Relations.CAN_SIGN, memberId),
                    whoCanSign(memberId, member), signatures.view(counting, account));
        });
    }

    @Override
    public List<Signature> sign(NewSignatures n) {
        return sign(n, null, null);
    }

    /** Package 12: the authorization of an activity, only in the version it has now. */
    List<Signature> signAuthorization(UUID activityId, UUID versionId, NewSignatures n) {
        return sign(n, null, type -> {
            if (!type.equals(activityId)) {
                throw Reads.notFound();
            }
            return authorization(activityId, versionId);
        });
    }

    /**
     * Package 10: signatures for the new round of a renewal, with that round and the member's section in it instead of
     * the current membership. Joins the caller's transaction; the caller checks that the member renews.
     */
    List<Signature> signInRound(NewSignatures n, UUID roundId, UUID sectionId) {
        return sign(n, member -> new DocumentData.Membership(member, sectionId, roundId), null);
    }

    /** @param signable what that type is signed with; by default, one of the group's documents */
    private List<Signature> sign(NewSignatures n, Function<UUID, DocumentData.Membership> inRound, Function<UUID, Signable> signable) {
        Function<UUID, Signable> of = signable == null ? this::document : signable;
        validate(n);
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            SignatureData.TextRow text = signatures.text(n.versionId()).orElseThrow(Reads::notFound);
            List<Signature> r = new ArrayList<>();
            List<Event> events = new ArrayList<>();
            for (Item item : n.items()) {
                reads.block(item.memberId() + "/" + text.typeId());
                Optional<SignatureData.SignatureRow> existing = signatures.signature(item.id());
                if (existing.isPresent()) {
                    r.add(signatures.view(retry(existing.get(), account, item, text), account));
                    continue;
                }
                Context c = context(account, me, () -> of.apply(text.typeId()), item.memberId(),
                        inRound == null ? null : inRound.apply(item.memberId()));
                if (c.type().archived()) {
                    throw new BusinessError("document-type-archived", 409);
                }
                if (c.head().version() != text.version()) {
                    throw new BusinessError("text-version-outdated", 409, Map.of("currentVersionId", c.head().textId()));
                }
                SignatureData.WordingRow shown = signatures.wording(text.id(), n.language(), n.wording())
                        .filter(w -> w.sha256().equals(n.sha256()))
                        .orElseThrow(() -> new BusinessError("text-mismatch", 400));
                if (!fits(c.capacity(), shown.wording())) {
                    throw new BusinessError("text-mismatch", 400);
                }
                if (!access.can(account, Relations.CAN_SIGN, item.memberId())) {
                    throw new BusinessError("missing-right", 403, Map.of("right", "sign"));
                }
                String answer = answer(c.type().answerKind(), item.answer());
                List<SignatureData.SignatureRow> previous = signatures.signatures(item.memberId(), text.typeId());
                SignatureData.SignatureRow last = SignatureData.latestInRound(previous, c.type().validity(),
                        c.membership().roundId()).orElse(null);
                if (last != null && HOLDER.equals(last.capacity()) && ON_BEHALF.equals(c.capacity())) {
                    throw new BusinessError("answer-decided-by-holder", 409);
                }
                SignatureData.SignatureRow s = new SignatureData.SignatureRow(item.id(), item.memberId(), text.typeId(),
                        c.membership().roundId(), text.id(), text.version(), shown.language(), shown.wording(), shown.sha256(),
                        answer, account, c.familyPerson(), c.capacity(), ON_BEHALF.equals(c.capacity())
                                ? authorizationConfirmed(item.memberId(), c.familyPerson()) : null,
                        HOLDER.equals(c.capacity()) ? "holder" : "sign", reads.now().toInstant(), n.appVersion(), "simple",
                        last == null ? null : last.id());
                signatures.insert(s);
                events.add(Event.of("groups.document-signed.v1", Map.of("signatureId", s.id().toString(),
                        "memberId", s.memberId().toString(), "documentTypeId", s.typeId().toString(),
                        "roundId", s.roundId().toString(), "textVersion", s.textVersion(), "capacity", s.capacity())));
                if (YES_NO.equals(c.type().answerKind()) && last != null && !last.answer().equals(answer)) {
                    events.add(Event.of("groups.consent-changed.v1", Map.of("signatureId", s.id().toString(),
                            "previousSignatureId", last.id().toString(), "memberId", s.memberId().toString(),
                            "documentTypeId", s.typeId().toString(), "roundId", s.roundId().toString())));
                }
                r.add(signatures.view(s, account));
            }
            events.forEach(outbox::publish);
            return r;
        });
    }

    @Override
    public Copy copy(UUID signatureId) {
        UUID account = DocumentAccess.account();
        Set<UUID> me = access.myPeople();
        return db.tx().inGroup(() -> {
            SignatureData.SignatureRow s = signatures.signature(signatureId).orElseThrow(Reads::notFound);
            if (access.familyPerson(account, me, s.memberId()).isEmpty()
                    || (!access.canSee(account, s.memberId()) && !access.can(account, Relations.CAN_SIGN, s.memberId()))) {
                throw Reads.notFound();
            }
            return copies.copy(s);
        });
    }

    @Override
    public Copy kraalCopy(UUID signatureId) {
        UUID account = DocumentAccess.account();
        CurrentContext.tenantRequired();
        return db.tx().inGroup(() -> {
            SignatureData.SignatureRow s = signatures.signature(signatureId).orElseThrow(Reads::notFound);
            if (!access.can(account, Relations.VIEW_IN_KRAAL, s.memberId())) {
                throw Reads.notFound();
            }
            return copies.copy(s);
        });
    }

    // --- rules ---

    /**
     * Who acts for the member and in what capacity, by the server's clock in the group's time zone: whoever turns 18
     * while their mother reads is signed for on their behalf. A member who is not the account's answers 404.
     */
    private Context context(UUID account, Set<UUID> me, Supplier<Signable> what, UUID memberId, DocumentData.Membership inRound) {
        UUID person = access.requireFamily(account, me, memberId);
        Signable s = what.get();
        Documents.TypeInfo t = s.type();
        DocumentData.Membership m = inRound != null ? inRound : data.membership(memberId).orElseThrow(Reads::notFound);
        if (!DocumentData.applies(t, m.sectionId()) && !data.requested(memberId, t.id(), m.roundId())) {
            throw Reads.notFound();
        }
        String capacity;
        if (person.equals(memberId)) {
            capacity = HOLDER;
        } else if (reads.adult(reads.personOrError(memberId).birthDate())) {
            capacity = ON_BEHALF;
        } else {
            capacity = GUARDIAN;
        }
        return new Context(t, s.head(), m, person, capacity);
    }

    private Signable document(UUID typeId) {
        Documents.TypeInfo t = data.type(typeId).filter(x -> DocumentData.READ_AND_SIGN.equals(x.documentClass()))
                .orElseThrow(Reads::notFound);
        return new Signable(t, signatures.head(typeId).orElseThrow(Reads::notFound));
    }

    /** The version the activity says, not the last one published: that one may be of a change that was never saved. */
    private Signable authorization(UUID activityId, UUID versionId) {
        Documents.TypeInfo t = data.authorization(activityId).orElseThrow(Reads::notFound);
        SignatureData.TextRow text = signatures.text(versionId).filter(x -> x.typeId().equals(activityId)).orElseThrow(Reads::notFound);
        int lowest = signatures.head(activityId).orElseThrow(Reads::notFound).minVersion();
        return new Signable(t, new SignatureData.Head(activityId, text.id(), text.version(), Math.min(lowest, text.version())));
    }

    static String wordingFor(String capacity) {
        return switch (capacity) {
            case HOLDER -> ADULT;
            case ON_BEHALF -> ON_BEHALF;
            default -> GUARDIAN;
        };
    }

    /** The wording shown fits who signs; a guardian text is accepted on behalf of whoever turned 18 while it was read. */
    static boolean fits(String capacity, String wording) {
        return wordingFor(capacity).equals(wording) || (ON_BEHALF.equals(capacity) && GUARDIAN.equals(wording));
    }

    /** The text in the language asked for, or the next one in its chain (Valencian, Catalan, Spanish). */
    Optional<SignatureData.WordingRow> served(UUID textId, Language language, String wording) {
        for (Language l : (language == null ? Language.ES_ES : language).chain()) {
            Optional<SignatureData.WordingRow> w = signatures.wording(textId, l.label(), wording);
            if (w.isPresent()) {
                return w;
            }
        }
        return Optional.empty();
    }

    static String answer(String answerKind, String answer) {
        if (YES_NO.equals(answerKind)) {
            if (!YES.equals(answer) && !NO.equals(answer)) {
                throw new BusinessError("invalid-request", 400);
            }
            return answer;
        }
        if (answer != null) {
            throw new BusinessError("invalid-request", 400);
        }
        return SIGNED;
    }

    /** D2: the adult member confirmed (from their own account) the rights of this relative, the sign right included. */
    private boolean authorizationConfirmed(UUID member, UUID relative) {
        return reads.guardians(member).stream().filter(g -> g.guardianId().equals(relative))
                .anyMatch(g -> "holder".equals(g.origin()) && g.rights().contains("sign"));
    }

    List<String> whoCanSign(UUID memberId, Reads.Person member) {
        List<String> r = new ArrayList<>();
        if (reads.holderOf(memberId).isPresent()) {
            r.add(member.name() + " " + member.surnames());
        }
        reads.guardians(memberId).stream().filter(g -> g.rights().contains("sign")).forEach(g -> r.add(g.name() + " " + g.surnames()));
        return r;
    }

    /** A retry of a signature already saved returns it; the same id for anything else is a conflict. */
    private static SignatureData.SignatureRow retry(SignatureData.SignatureRow s, UUID account, Item item, SignatureData.TextRow text) {
        if (!s.accountId().equals(account) || !s.memberId().equals(item.memberId()) || !s.textId().equals(text.id())) {
            throw new BusinessError("conflict", 409);
        }
        return s;
    }

    private static void validate(NewSignatures n) {
        if (n == null || n.versionId() == null || Language.fromLabel(n.language()).isEmpty()
                || n.wording() == null || !Set.of(GUARDIAN, ADULT, ON_BEHALF).contains(n.wording()) || n.sha256() == null
                || !SHA256.matcher(n.sha256()).matches() || n.items() == null || n.items().isEmpty()
                || n.items().size() > MAX_ITEMS || n.items().stream().anyMatch(java.util.Objects::isNull)
                || (n.appVersion() != null && n.appVersion().length() > 40)) {
            throw new BusinessError("invalid-request", 400);
        }
        Set<UUID> ids = new HashSet<>();
        Set<UUID> members = new HashSet<>();
        for (Item i : n.items()) {
            if (i.id() == null || i.memberId() == null || !ids.add(i.id()) || !members.add(i.memberId())) {
                throw new BusinessError("invalid-request", 400);
            }
        }
    }
}
