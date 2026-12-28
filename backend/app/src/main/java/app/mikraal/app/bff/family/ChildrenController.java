package app.mikraal.app.bff.family;

import app.mikraal.groups.api.Documents;
import app.mikraal.groups.api.Families;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 03. Children, record and "Who can act for me" for the family app. It only adapts: permissions are
 * checked in the groups module. Family API types of its own (no contact details of other guardians).
 */
@RestController
class ChildrenController {

    record Section(UUID id, String name, String type) {
    }

    record DocumentCount(int upToDate, int total, int yours) {
    }

    record Child(UUID id, String name, String surnames, Section section, Set<String> myRights, DocumentCount documents) {
    }

    record MyChildren(List<Child> children, List<String> unavailable) {
    }

    record SeenGuardian(UUID personId, String name, String surnames, String relationship, Set<String> rights, boolean isMe) {
    }

    record NamedPerson(UUID personId, String name, String surnames) {
    }

    record ChildRecord(UUID id, String name, String surnames, LocalDate birthDate, Section section,
                       String inGroupSince, boolean adult, boolean managedByHolder, Set<String> myRights,
                       List<SeenGuardian> guardians, List<NamedPerson> authorizedToPickUp, Address address, String phone,
                       String school, List<String> pendingDataFields, long version) {
    }

    record Address(String line, String postalCode, String municipality, String province) {
    }

    record Authorization(UUID personId, String name, String surnames, String relationship, Set<String> rights,
                        Instant confirmedAt) {
    }

    record MyRecord(UUID id, String name, String surnames, LocalDate birthDate, Section section, String inGroupSince,
                   List<Authorization> authorizations, Address address, String phone, String school,
                   List<String> pendingDataFields, long version) {
    }

    record AuthorizationChange(Set<String> rights) {
    }

    private static final Logger LOG = LoggerFactory.getLogger(ChildrenController.class);

    private final Families families;
    private final Documents documents;

    ChildrenController(Families families, Documents documents) {
        this.families = families;
        this.documents = documents;
    }

    @GetMapping(path = "/v1/family/children", produces = "application/json")
    MyChildren children() {
        List<Families.Child> children = families.myChildren();
        Optional<Map<UUID, Documents.Count>> counts = documentCounts();
        return new MyChildren(children.stream().map(h -> new Child(h.id(), h.name(), h.surnames(), section(h.section()),
                h.myRights(), counts.map(c -> c.get(h.id())).map(c -> new DocumentCount(c.upToDate(), c.total(), c.yours()))
                        .orElse(null))).toList(),
                counts.isPresent() ? List.of() : List.of("documents"));
    }

    /** Empty if they could not be worked out: the children are shown all the same, and the answer says what is missing. */
    private Optional<Map<UUID, Documents.Count>> documentCounts() {
        try {
            return Optional.of(documents.childrenCounts());
        } catch (RuntimeException e) {
            // Only the kind of failure: a message could carry personal data.
            LOG.warn("The documents of the children could not be counted: {}", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }

    @GetMapping(path = "/v1/family/children/{id}", produces = "application/json")
    ChildRecord child(@PathVariable UUID id) {
        Families.Details f = families.childRecord(id);
        return new ChildRecord(f.id(), f.name(), f.surnames(), f.birthDate(), section(f.section()), f.inGroupSince(),
                f.adult(), f.managedByHolder(), f.myRights(),
                f.guardians().stream().map(t -> new SeenGuardian(t.personId(), t.name(), t.surnames(), t.relationship(),
                        t.rights(), t.isMe())).toList(),
                f.guardians().stream().filter(t -> t.rights().contains("pickup"))
                        .map(t -> new NamedPerson(t.personId(), t.name(), t.surnames())).toList(),
                address(f.data().data().address()), f.data().data().phone(), f.data().data().school(),
                List.copyOf(f.data().pendingFields()), f.version());
    }

    @GetMapping(path = "/v1/family/me/record", produces = "application/json")
    MyRecord myRecord() {
        return myRecord(families.myRecord());
    }

    @PutMapping(path = "/v1/family/me/authorizations/{personId}", consumes = "application/json", produces = "application/json")
    MyRecord change(@PathVariable UUID personId, @RequestBody AuthorizationChange change) {
        return myRecord(families.changeAuthorization(personId, change.rights()));
    }

    private static MyRecord myRecord(Families.Details f) {
        return new MyRecord(f.id(), f.name(), f.surnames(), f.birthDate(), section(f.section()), f.inGroupSince(),
                f.guardians().stream().map(t -> new Authorization(t.personId(), t.name(), t.surnames(), t.relationship(),
                        t.rights(), t.confirmedAt())).toList(),
                address(f.data().data().address()), f.data().data().phone(), f.data().data().school(),
                List.copyOf(f.data().pendingFields()), f.version());
    }

    static Address address(app.mikraal.groups.api.MemberDataChanges.Address a) {
        return a == null ? null : new Address(a.line(), a.postalCode(), a.municipality(), a.province());
    }

    private static Section section(Families.Section s) {
        return s == null ? null : new Section(s.id(), s.name(), s.type());
    }
}
