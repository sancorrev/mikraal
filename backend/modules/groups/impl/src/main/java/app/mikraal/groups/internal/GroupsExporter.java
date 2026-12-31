package app.mikraal.groups.internal;

import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.Stream;

import app.mikraal.groups.api.DocumentFiles;
import app.mikraal.groups.api.Documents;
import app.mikraal.groups.api.Enrollments;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.HealthRecords;
import app.mikraal.groups.api.MemberDataChanges;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.personaldata.Export;
import app.mikraal.platform.personaldata.Export.Fields;
import app.mikraal.platform.personaldata.ExportScope;
import app.mikraal.platform.personaldata.ExportScope.Person;
import app.mikraal.platform.personaldata.PersonalDataExporter;

/**
 * Package 14. What the group knows about each person. It asks the same operations the app uses, so a right the account
 * does not have leaves its part out; of the other guardians, only the name and the relationship, and never the reason of a
 * change of rights.
 */
final class GroupsExporter implements PersonalDataExporter {

    static final Set<String> SECTIONS = Set.of("people", "memberships", "documents", "signatures", "health", "health-changes", "health-accesses",
            "data-changes", "update-confirmations", "renewals", "enrollments", "rights-requests");

    private final ModuleDb db;
    private final Families families;
    private final Documents documents;
    private final DocumentFiles files;
    private final HealthRecords health;
    private final MemberDataChanges changes;
    private final Enrollments enrollments;

    GroupsExporter(ModuleDb db, Families families, Documents documents, DocumentFiles files, HealthRecords health, MemberDataChanges changes,
                   Enrollments enrollments) {
        this.db = db;
        this.families = families;
        this.documents = documents;
        this.files = files;
        this.health = health;
        this.changes = changes;
        this.enrollments = enrollments;
    }

    @Override
    public String module() {
        return "groups";
    }

    @Override
    public Set<String> sections() {
        return SECTIONS;
    }

    @Override
    public void export(ExportScope scope, Export out) {
        scope.people().forEach(p -> person(p, out));
        for (Person p : scope.with("view")) {
            memberships(p, out);
        }
        for (Person p : scope.people()) {
            if (p.rights().contains("view") || p.rights().contains("documents")) {
                documents(p, out);
                signatures(p, out);
            }
        }
        for (Person p : scope.with("view")) {
            health(p, scope, out);
            dataChanges(p, out);
            confirmations(p, out);
            renewals(p, out);
        }
        if (scope.wholeFamily()) {
            enrollments(out);
        }
        scope.people().forEach(p -> requests(p, out));
    }

    private void person(Person p, Export out) {
        Fields f = out.add("people").text("name", p.name()).text("surnames", p.surnames()).codes("rights", p.rights());
        if (!p.rights().contains("view")) {
            return;
        }
        Families.Details d = p.isMe() ? families.myRecord() : families.childRecord(p.id());
        MemberDataChanges.MemberData data = d.data() == null ? null : d.data().data();
        f.date("birthDate", d.birthDate());
        if (data != null) {
            MemberDataChanges.Address a = data.address();
            f.text("address", a == null ? null : join(", ", a.line(), join(" ", a.postalCode(), a.municipality()), a.province()))
                    .text("phone", data.phone()).text("school", data.school());
        }
        f.text("inGroupSince", d.inGroupSince())
                .texts("guardians", d.guardians().stream().map(g -> join(" ", g.name(), g.surnames())
                        + (g.relationship() == null ? "" : " (" + g.relationship() + ")")).toList());
    }

    private void memberships(Person p, Export out) {
        read("""
                select s.name, r.name, m.role, m.valid_from, m.valid_to from membership m join section s on s.id = m.section_id
                join round r on r.id = m.round_id where m.person_id = ? order by m.valid_from""", p.id(), rs -> out.add("memberships")
                .text("person", p.fullName()).text("section", rs.getString(1)).text("round", rs.getString(2)).code("role", rs.getString(3))
                .instant("from", rs.getTimestamp(4).toInstant()).instant("to", instant(rs.getTimestamp(5))));
    }

    private void documents(Person p, Export out) {
        Documents.Overview all = p.isMe() ? documents.myDocuments() : documents.childDocuments(p.id());
        for (Documents.Document document : all.documents()) {
            Documents.Detail d = p.isMe() ? documents.myDocument(document.type().id()) : documents.childDocument(p.id(), document.type().id());
            boolean medical = DocumentAccess.MEDICAL.equals(document.type().category());
            for (Documents.Request r : d.history()) {
                Documents.Content c = r.result() == null ? r.submitted() : r.result();
                List<Documents.FileInfo> of = Stream.of(r.submitted(), r.result()).filter(Objects::nonNull).flatMap(x -> x.files().stream())
                        .distinct().toList();
                out.add("documents").text("person", p.fullName()).text("document", document.type().name()).code("status", r.status())
                        .instant("sentAt", r.submittedAt()).instant("resolvedAt", r.resolvedAt()).date("expiresOn", c == null ? null : c.expiresOn())
                        .text("messageFromGroup", r.familyMessage()).texts("files", of.stream().map(Documents.FileInfo::name).toList());
                if (!medical || p.rights().contains("view")) {
                    of.forEach(i -> file(i, p, document.type().name(), out));
                }
            }
        }
    }

    /** Straight from the table: the authorizations of activities are signed like the rest, but are not among the documents. */
    private void signatures(Person p, Export out) {
        read("""
                select t.name, r.name, s.answer, s.signed_at, w.name, w.surnames, s.capacity, s.text_version from signature s
                join document_type t on t.id = s.document_type_id join round r on r.id = s.round_id join person w on w.id = s.signer_person_id
                where s.member_id = ? order by s.signed_at desc, s.id""", p.id(), rs -> out.add("signatures").text("person", p.fullName())
                .text("document", rs.getString(1)).text("round", rs.getString(2)).code("answer", rs.getString(3))
                .instant("signedAt", instant(rs.getTimestamp(4))).text("signedBy", join(" ", rs.getString(5), rs.getString(6)))
                .code("capacity", rs.getString(7)).text("textVersion", rs.getString(8)));
    }

    private void file(Documents.FileInfo i, Person p, String document, Export out) {
        String name = p.fullName() + " - " + document + " - " + i.name();
        if (!out.fits(name, i.size())) {
            return;
        }
        try {
            DocumentFiles.Opened o = files.open(documents.link(i.id()).token());
            out.file("documents", name, o.mimeType(), o.content());
        } catch (BusinessError e) {
            // Deleted or replaced: its line in the list says it existed.
            if (e.status() != 403 && e.status() != 404) {
                throw e;
            }
        }
    }

    private void health(Person p, ExportScope scope, Export out) {
        HealthRecords.FamilyRecord r = p.isMe() ? health.myRecord(scope.language()) : health.record(p.id(), scope.language());
        if (r.approved() != null) {
            content(out.add("health").text("person", p.fullName()).instant("reviewedAt", r.approved().reviewedAt()), r.approved().content(), r.form());
        }
        for (HealthRecords.Change c : Stream.of(r.pendingChange(), r.lastResolution()).filter(Objects::nonNull).toList()) {
            content(out.add("health-changes").text("person", p.fullName()).code("status", c.status()).instant("sentAt", c.submittedAt())
                    .instant("resolvedAt", c.resolvedAt()).text("messageFromGroup", c.familyMessage()), c.submitted(), r.form());
        }
        for (HealthRecords.Access a : p.isMe() ? health.myAccesses() : health.accesses(p.id())) {
            out.add("health-accesses").text("person", p.fullName()).instant("at", a.at()).text("by", join(" ", a.name(), a.surnames()))
                    .code("position", a.position());
        }
    }

    private static void content(Fields f, HealthRecords.Content c, HealthRecords.Form form) {
        if (c == null) {
            return;
        }
        if (c.allergies() != null) {
            f.code("allergies", c.allergies().answer()).texts("allergyList", c.allergies().items() == null ? List.of() : c.allergies().items().stream()
                    .map(a -> join("; ", a.what(), a.reaction(), a.action())).toList());
        }
        if (c.medication() != null) {
            f.code("medication", c.medication().answer()).texts("medicineList", c.medication().items() == null ? List.of() : c.medication().items().stream()
                    .map(m -> join("; ", m.name(), m.dose(), m.schedule())).toList());
        }
        block(f, "diet", c.diet());
        block(f, "conditions", c.conditions());
        block(f, "observations", c.observations());
        f.texts("emergencyContacts", c.emergencyContacts() == null ? List.of()
                : c.emergencyContacts().stream().map(x -> join("; ", x.name(), x.phone(), x.relationship())).toList());
        f.texts("otherAnswers", c.extraFields() == null ? List.of() : c.extraFields().stream().map(x -> join(": ", form.fields().stream()
                .filter(k -> k.id().equals(x.fieldId())).map(HealthRecords.Field::label).findFirst().orElse(null), join(" ", x.answer(), x.text()))).toList());
    }

    private static void block(Fields f, String name, HealthRecords.Block b) {
        if (b != null) {
            f.code(name, b.answer()).text(name + "Details", b.details());
        }
    }

    private void dataChanges(Person p, Export out) {
        for (MemberDataChanges.Change c : (p.isMe() ? changes.myChanges() : changes.changes(p.id())).changeRequests()) {
            MemberDataChanges.MemberData v = c.value();
            Fields f = out.add("data-changes").text("person", p.fullName()).code("status", c.status()).instant("sentAt", c.submittedAt())
                    .instant("resolvedAt", c.resolvedAt()).codes("changedFields", c.fields());
            if (v != null) {
                MemberDataChanges.Address a = v.address();
                f.text("newName", v.name()).text("newSurnames", v.surnames()).date("newBirthDate", v.birthDate())
                        .text("newAddress", a == null ? null : join(", ", a.line(), join(" ", a.postalCode(), a.municipality()), a.province()))
                        .text("newPhone", v.phone()).text("newSchool", v.school());
            }
            f.texts("messageFromGroup", c.decisions() == null ? List.of()
                    : c.decisions().stream().map(MemberDataChanges.Decision::reason).filter(Objects::nonNull).toList());
        }
    }

    private void confirmations(Person p, Export out) {
        read("select confirmed_at, blocks->>'data', blocks->>'guardians', blocks->>'documents', blocks->>'health' from update_confirmation "
                + "where member_id = ? order by confirmed_at", p.id(), rs -> out.add("update-confirmations").text("person", p.fullName())
                .instant("confirmedAt", rs.getTimestamp(1).toInstant()).code("reviewedData", rs.getString(2)).code("reviewedGuardians", rs.getString(3))
                .code("reviewedDocuments", rs.getString(4)).code("reviewedHealth", rs.getString(5)));
    }

    private void renewals(Person p, Export out) {
        read("""
                select r.name, n.status, n.decided_at, n.completed_at from renewal n join round r on r.id = n.round_id
                where n.member_id = ? order by r.valid_from""", p.id(), rs -> out.add("renewals").text("person", p.fullName())
                .text("round", rs.getString(1)).code("renewalStatus", rs.getString(2)).instant("decidedAt", instant(rs.getTimestamp(3)))
                .instant("completedAt", instant(rs.getTimestamp(4))));
        read("select last_day, registered_at from withdrawal where member_id = ? order by registered_at", p.id(), rs -> out.add("memberships")
                .text("person", p.fullName()).date("lastDay", rs.getObject(1, java.time.LocalDate.class)));
    }

    private void enrollments(Export out) {
        UUID tenant = CurrentContext.tenantRequired();
        for (Enrollments.Application a : enrollments.mine()) {
            if (!tenant.equals(a.groupId())) {
                continue;
            }
            Enrollments.MemberData m = a.member();
            Fields f = out.add("enrollments").text("person", m == null ? null : join(" ", m.name(), m.surnames())).code("enrollmentStatus", a.status())
                    .text("round", a.roundName()).instant("sentAt", a.submittedAt()).instant("resolvedAt", a.decidedAt());
            if (m != null) {
                f.date("birthDate", m.birthDate()).text("siblings", m.siblingsInGroup());
            }
            f.texts("guardians", a.guardians() == null ? List.of() : a.guardians().stream().map(g -> join(" ", g.name(), g.surnames())
                            + (g.relationship() == null ? "" : " (" + g.relationship() + ")")).toList())
                    .text("emergencyContact", a.emergencyContact() == null ? null : join("; ", a.emergencyContact().name(), a.emergencyContact().phone()))
                    .text("messageFromGroup", a.groupMessage());
        }
    }

    private void requests(Person p, Export out) {
        read("select kind, status, submitted_at, resolved_at, last_day, reason from rights_request where member_id = ? order by submitted_at", p.id(),
                rs -> out.add("rights-requests").text("person", p.fullName()).code("kind", rs.getString(1)).code("requestStatus", rs.getString(2))
                        .instant("sentAt", rs.getTimestamp(3).toInstant()).instant("resolvedAt", instant(rs.getTimestamp(4)))
                        .date("lastDay", rs.getObject(5, java.time.LocalDate.class)).text("messageFromGroup", rs.getString(6)));
    }

    private interface Row {
        Fields read(java.sql.ResultSet rs) throws java.sql.SQLException;
    }

    private void read(String sql, UUID person, Row row) {
        Supplier<List<Fields>> all = () -> db.jdbc().sql(sql).param(person).query((rs, n) -> row.read(rs)).list();
        db.tx().readOnly(all);
    }

    private static Instant instant(java.sql.Timestamp t) {
        return t == null ? null : t.toInstant();
    }

    private static String join(String separator, String... parts) {
        String r = String.join(separator, Stream.of(parts).filter(x -> x != null && !x.isBlank()).toList());
        return r.isEmpty() ? null : r;
    }
}
