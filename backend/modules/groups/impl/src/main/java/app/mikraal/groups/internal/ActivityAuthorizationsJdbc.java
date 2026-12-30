package app.mikraal.groups.internal;

import app.mikraal.groups.api.ActivityAuthorizations;
import app.mikraal.groups.api.DocumentReview;
import app.mikraal.groups.api.Signatures;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.language.Language;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Package 12. The authorizations of activities, over the texts and signatures of package 06: each activity has its own
 * type, with the activity's id, that is never one of the group's documents.
 */
class ActivityAuthorizationsJdbc implements ActivityAuthorizations {

    private final ModuleDb db;
    private final Reads reads;
    private final DocumentData types;
    private final SignatureData data;
    private final SignaturesJdbc signatures;
    private final ActivityAuthorizationTemplate template;

    ActivityAuthorizationsJdbc(ModuleDb db, Reads reads, DocumentData types, SignatureData data, SignaturesJdbc signatures,
                               ConsentTexts texts) {
        this.db = db;
        this.reads = reads;
        this.types = types;
        this.data = data;
        this.signatures = signatures;
        this.template = texts.activityAuthorization();
    }

    @Override
    public List<DocumentReview.Wordings> preview(Terms terms) {
        return template.write(terms);
    }

    @Override
    public Version publish(UUID activityId, Terms terms, boolean signAgain) {
        UUID account = DocumentAccess.account();
        List<DocumentReview.Wordings> texts = template.write(terms);
        return db.tx().inGroup(() -> {
            reads.block("activity-authorization/" + activityId);
            db.jdbc().sql("""
                    insert into document_type (id, tenant_id, name, explanation, document_class, category, reviewer, requires_signature,
                      validity, mandatory, answer_kind, purpose, created_at, updated_at)
                    values (?, ?, ?, ?, 'read-and-sign', 'administrative', 'group_coordinator', true, 'permanent', false, 'acknowledge',
                      'activity-authorization', ?, ?) on conflict (id) do nothing""")
                    .params(activityId, CurrentContext.tenantRequired(), terms.title(), terms.title(), reads.now(), reads.now()).update();
            db.jdbc().sql("""
                    update document_type set name = ?, explanation = ?, updated_at = ?, version = version + 1
                    where id = ? and purpose = 'activity-authorization' and name <> ?""")
                    .params(terms.title(), terms.title(), reads.now(), activityId, terms.title()).update();
            // That id may already be a document's.
            types.authorization(activityId).orElseThrow(() -> new BusinessError("conflict", 409));
            SignatureData.Head last = data.head(activityId).orElse(null);
            if (last == null || !data.grouped(last.textId()).equals(texts)) {
                data.insertText(Ids.newId(), activityId, last == null ? 1 : last.version() + 1, last != null && signAgain, account, texts);
                last = data.head(activityId).orElseThrow();
            }
            return new Version(last.textId(), last.version(), last.minVersion());
        });
    }

    @Override
    public List<DocumentReview.Wordings> wordings(UUID versionId) {
        return db.tx().readOnly(() -> data.grouped(versionId));
    }

    @Override
    public Signatures.Text text(UUID activityId, UUID versionId, UUID memberId, Language language) {
        return signatures.authorization(activityId, versionId, memberId, language);
    }

    @Override
    public List<Signatures.Signature> sign(UUID activityId, UUID versionId, Signatures.NewSignatures signed) {
        return signatures.signAuthorization(activityId, versionId, signed);
    }

    @Override
    public Map<UUID, List<String>> whoCanSign(Collection<UUID> members) {
        return db.tx().readOnly(() -> {
            Map<UUID, List<String>> r = new HashMap<>();
            members.forEach(m -> reads.person(m).ifPresent(p -> r.put(m, signatures.whoCanSign(m, p))));
            return r;
        });
    }
}
