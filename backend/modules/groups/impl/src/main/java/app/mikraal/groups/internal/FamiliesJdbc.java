package app.mikraal.groups.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Forbidden;
import app.mikraal.groups.api.Families;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.errors.BusinessError;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Package 03. Children, record and the holder's authorizations, in the active group. */
class FamiliesJdbc implements Families {

    private final ModuleDb db;
    private final Reads reads;
    private final Accounts accounts;
    private final Permissions permissions;
    private final GuardianRights guardianRights;
    private final HomeReads home;

    FamiliesJdbc(ModuleDb db, Reads reads, Accounts accounts, Permissions permissions, GuardianRights guardianRights,
                 HomeReads home) {
        this.db = db;
        this.reads = reads;
        this.accounts = accounts;
        this.permissions = permissions;
        this.guardianRights = guardianRights;
        this.home = home;
    }

    @Override
    public List<Child> myChildren() {
        UUID tenant = CurrentContext.tenantRequired();
        Set<UUID> me = myPeople(tenant);
        return db.tx().inGroup(() -> {
            List<Child> children = new ArrayList<>();
            for (UUID person : me) {
                for (UUID member : reads.membersOf(person)) {
                    Reads.Person p = reads.person(member).orElse(null);
                    if (p == null) {
                        continue;
                    }
                    Set<String> mine = reads.guardians(member).stream().filter(t -> t.guardianId().equals(person))
                            .findFirst().map(Reads.CurrentGuardian::rights).orElse(Set.of());
                    children.add(new Child(p.id(), p.name(), p.surnames(), reads.section(member).orElse(null), mine));
                }
            }
            children.sort((a, b) -> a.name().compareTo(b.name()));
            return children;
        });
    }

    @Override
    public List<Managed> managedPeople() {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        if (CurrentContext.tenantId().isEmpty()) {
            return List.of();
        }
        Set<UUID> me = myPeople(CurrentContext.tenantRequired());
        List<Reads.Mine> mine = home.people(account, me);
        List<Managed> r = new ArrayList<>();
        mine.stream().filter(Reads.Mine::own).filter(p -> permissions.can(account, Relations.HOLDER, FgaObject.member(p.id())))
                .forEach(p -> r.add(new Managed(p.id(), p.name(), p.surnames(), true, Families.RIGHTS)));
        mine.stream().filter(p -> !p.own()).sorted(Comparator.comparing(Reads.Mine::name)).forEach(c -> {
            if (r.stream().noneMatch(m -> m.id().equals(c.id()))) {
                r.add(new Managed(c.id(), c.name(), c.surnames(), false, c.rights()));
            }
        });
        return r;
    }

    @Override
    public Details childRecord(UUID memberId) {
        UUID tenant = CurrentContext.tenantRequired();
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        Set<UUID> me = myPeople(tenant);
        return db.tx().inGroup(() -> {
            // A member who is not the account's child, or from another group, responds like a missing one.
            Reads.Person p = reads.person(memberId).orElseThrow(Reads::notFound);
            List<Reads.CurrentGuardian> guardians = reads.guardians(memberId);
            Reads.CurrentGuardian mine = guardians.stream().filter(t -> me.contains(t.guardianId())).findFirst()
                    .orElseThrow(Reads::notFound);
            if (!permissions.can(account, Relations.CAN_VIEW, FgaObject.member(memberId))) {
                throw new BusinessError("missing-right", 403, Map.of("right", "view"));
            }
            return details(p, guardians, Set.of(mine.guardianId()), mine.rights());
        });
    }

    @Override
    public Details myRecord() {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        CurrentContext.tenantRequired();
        return db.tx().inGroup(() -> {
            UUID person = reads.holderRecord(account).orElseThrow(() -> new BusinessError("not-a-holder", 404));
            permissions.require(account, Relations.HOLDER, FgaObject.member(person));
            return details(reads.personOrError(person), reads.guardians(person), Set.of(), Families.RIGHTS);
        });
    }

    @Override
    public Details changeAuthorization(UUID guardianPersonId, Set<String> rights) {
        Set<String> updated = Reads.validate(rights);
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        CurrentContext.tenantRequired();
        UUID member = db.tx().inGroup(() -> {
            UUID person = reads.holderRecord(account).orElseThrow(() -> new BusinessError("not-a-holder", 404));
            permissions.require(account, Relations.HOLDER, FgaObject.member(person));
            Reads.CurrentGuardian guardian = reads.guardians(person).stream().filter(t -> t.guardianId().equals(guardianPersonId))
                    .findFirst().orElseThrow(Reads::notFound);
            // Confirming without changes is stored too: it is the confirmation D2 asks for.
            guardianRights.change(guardian, person, updated, "holder", null, account);
            return person;
        });
        guardianRights.awaitApplied(guardianPersonId, member, updated);
        return myRecord();
    }

    private Details details(Reads.Person p, List<Reads.CurrentGuardian> guardians, Set<UUID> me, Set<String> myRights) {
        List<Guardian> seen = guardians.stream().map(t -> new Guardian(t.guardianId(), t.name(), t.surnames(), t.relationship(),
                t.rights(), me.contains(t.guardianId()), "holder".equals(t.origin()),
                "holder".equals(t.origin()) ? t.from() : null)).toList();
        boolean holder = reads.holderOf(p.id()).isPresent();
        return new Details(p.id(), p.name(), p.surnames(), p.birthDate(), reads.section(p.id()).orElse(null),
                reads.inGroupSince(p.id()), reads.adult(p.birthDate()), holder, myRights, seen,
                reads.currentData(p.id()), p.version());
    }

    private Set<UUID> myPeople(UUID tenant) {
        Set<UUID> r = new java.util.HashSet<>();
        accounts.myLinks().stream().filter(v -> v.tenantId().equals(tenant)).forEach(v -> r.add(v.personId()));
        return r;
    }
}
