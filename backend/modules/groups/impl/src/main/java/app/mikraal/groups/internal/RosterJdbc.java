package app.mikraal.groups.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Permissions.Check;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Forbidden;
import app.mikraal.groups.api.Roster;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Invitations;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.navigation.Entry;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Package 03. Roster, member record, guardian rights and manual registration, for the kraal web. */
class RosterJdbc implements Roster {

    /** Who has a roster: whoever sees that of some section. */
    static final Entry LIST = new Entry(Set.of(), Set.of(Relations.VIEW_ROSTER));

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final Accounts accounts;
    private final Permissions permissions;
    private final GuardianRights guardianRights;
    private final InvitationsJdbc invitations;
    private final DocumentData documentData;

    RosterJdbc(ModuleDb db, Outbox outbox, Reads reads, Accounts accounts, Permissions permissions, GuardianRights guardianRights,
              InvitationsJdbc invitations, DocumentData documentData) {
        this.documentData = documentData;
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.accounts = accounts;
        this.permissions = permissions;
        this.guardianRights = guardianRights;
        this.invitations = invitations;
    }

    @Override
    public List<Member> list(UUID sectionId, String search, Boolean onlyAdults, boolean onlyPendingDocuments) {
        UUID tenant = CurrentContext.tenantRequired();
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        Set<UUID> visible = new HashSet<>(permissions.objectsWith(account, Relations.VIEW_ROSTER, "section"));
        return db.tx().inGroup(() -> {
            // Only this group's sections (RLS) the person can see; with none, they are not kraal of this group.
            List<UUID> mine = db.jdbc().sql("select id from section order by min_age").query(UUID.class).list().stream()
                    .filter(visible::contains).toList();
            if (mine.isEmpty()) {
                throw new Forbidden();
            }
            // A section they cannot see (or from another group) gives an empty list, like a section without members.
            List<UUID> sections = mine.stream().filter(x -> sectionId == null || x.equals(sectionId)).toList();
            if (sections.isEmpty()) {
                return List.<Member>of();
            }
            Timestamp now = reads.now();
            String pattern = search == null || search.isBlank() ? null
                    : "%" + search.trim().toLowerCase(Locale.ROOT).replace("%", "").replace("_", "") + "%";
            List<UUID> ids = db.jdbc().sql("""
                    select p.id from person p join membership pe on pe.person_id = p.id
                    where pe.role = 'member' and pe.section_id = any(?) and pe.valid_from <= ? and (pe.valid_to is null or pe.valid_to > ?)
                      and p.deleted_at is null
                      and (cast(? as text) is null or lower(p.name || ' ' || p.surnames) like cast(? as text))
                    order by p.surnames, p.name, p.id""")
                    .params(sections.toArray(UUID[]::new), now, now, pattern, pattern).query(UUID.class).list();
            Map<UUID, UUID> withAccount = accountsOf(ids);
            Map<UUID, List<DocumentData.Item>> documents = documentData.items(documentData.memberships(ids));
            List<Member> r = new ArrayList<>();
            for (UUID id : ids) {
                Member e = member(reads.personOrError(id), withAccount, documents.getOrDefault(id, List.of()));
                if ((!Boolean.TRUE.equals(onlyAdults) || e.adult()) && (!onlyPendingDocuments || e.pendingDocuments() > 0)) {
                    r.add(e);
                }
            }
            return r;
        });
    }

    @Override
    public Details details(UUID memberId) {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        CurrentContext.tenantRequired();
        return db.tx().inGroup(() -> recordFor(account, memberId));
    }

    @Override
    public Details changeRights(UUID memberId, UUID guardianPersonId, Set<String> rights, String reason) {
        Set<String> updated = Reads.validate(rights);
        if (reason == null || reason.isBlank() || reason.length() > 500) {
            throw new BusinessError("invalid-request", 400);
        }
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        CurrentContext.tenantRequired();
        db.tx().inGroup(() -> {
            reads.person(memberId).orElseThrow(Reads::notFound);
            Access access = access(account, memberId);
            if (!access.managesRights()) {
                throw new Forbidden();
            }
            // Adult and holder of their record: they decide, not the coordinator nor the custody document.
            if (reads.holderOf(memberId).isPresent()) {
                throw new BusinessError("rights-decided-by-holder", 409);
            }
            Reads.CurrentGuardian guardian = reads.guardians(memberId).stream().filter(t -> t.guardianId().equals(guardianPersonId))
                    .findFirst().orElseThrow(Reads::notFound);
            guardianRights.change(guardian, memberId, updated, "coordinator", reason.trim(), account);
        });
        guardianRights.awaitApplied(guardianPersonId, memberId, updated);
        return details(memberId);
    }

    @Override
    public Details register(ManualRegistration registration) {
        UUID tenant = CurrentContext.tenantRequired();
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        permissions.require(account, Relations.MANAGE_FAMILIES, FgaObject.group(tenant));
        validate(registration);
        db.tx().inGroup(() -> {
            reads.block(registration.id());
            if (reads.person(registration.id()).isPresent()) {
                return false; // Retry with the same id: idempotent.
            }
            UUID round = db.jdbc().sql("select id from round where status = 'open'").query(UUID.class).optional()
                    .orElseThrow(() -> new BusinessError("conflict", 409));
            Integer exists = db.jdbc().sql("select count(*) from section where id = ?").param(registration.sectionId()).query(Integer.class).single();
            if (exists == 0) {
                throw Reads.notFound();
            }
            Timestamp now = reads.now();
            insertPerson(registration.id(), registration.name(), registration.surnames(), registration.birthDate(), now);
            db.jdbc().sql("""
                    insert into membership (id, tenant_id, person_id, section_id, round_id, role, valid_from)
                    values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, 'member', ?)""")
                    .params(Ids.newId(), registration.id(), registration.sectionId(), round, now).update();
            int order = 1;
            for (NewGuardian t : registration.guardians()) {
                if (reads.person(t.id()).isEmpty()) {
                    insertPerson(t.id(), t.name(), t.surnames(), null, now);
                }
                UUID guardianship = Ids.newId();
                db.jdbc().sql("""
                        insert into guardianship (id, tenant_id, guardian_id, member_id, relationship, contact_order, valid_from)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?)""")
                        .params(guardianship, t.id(), registration.id(), t.relationship(), order++, now).update();
                db.jdbc().sql("""
                        insert into guardian_rights (id, tenant_id, guardianship_id, rights, origin, actor_account_id, valid_from)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, 'signup', ?, ?)""")
                        .params(Ids.newId(), guardianship, Reads.validate(t.rights()).toArray(String[]::new), account, now).update();
            }
            outbox.publish(Event.of("groups.member-registered.v1",
                    Map.of("memberId", registration.id(), "sectionId", registration.sectionId())));
            return true;
        });
        // Also on a simultaneous retry: the response does not leave until the kraal can see it in OpenFGA.
        guardianRights.to(() -> permissions.can(account, Relations.VIEW_IN_KRAAL, FgaObject.member(registration.id())));
        return details(registration.id());
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    /** What somebody who can open a record manages of it. */
    private record Access(boolean managesFamilies, boolean managesRights) {
    }

    /** Outside what the person sees, it responds as if it did not exist. */
    private Access access(UUID account, UUID memberId) {
        Check view = new Check(Relations.VIEW_IN_KRAAL, FgaObject.member(memberId));
        Check families = new Check(Relations.MANAGE_FAMILIES, FgaObject.group(CurrentContext.tenantRequired()));
        Check rights = new Check(Relations.MANAGE_RIGHTS, FgaObject.member(memberId));
        Set<Check> allowed = permissions.allowed(account, List.of(view, families, rights));
        if (!allowed.contains(view)) {
            throw Reads.notFound();
        }
        return new Access(allowed.contains(families), allowed.contains(rights));
    }

    private Details recordFor(UUID account, UUID memberId) {
        Reads.Person p = reads.person(memberId).orElseThrow(Reads::notFound);
        Access access = access(account, memberId);
        List<Reads.CurrentGuardian> guardians = reads.guardians(memberId);
        List<UUID> people = new ArrayList<>();
        people.add(memberId);
        guardians.forEach(t -> people.add(t.guardianId()));
        Member e = member(p, accountsOf(people), documentData.membership(p.id()).map(documentData::items).orElse(List.of()));
        return new Details(e, p.birthDate(), reads.inGroupSince(memberId),
                access.managesFamilies() ? invitations.ofPeople(people) : null,
                access.managesRights() ? history(memberId) : null, reads.currentData(memberId), p.version());
    }

    private Member member(Reads.Person p, Map<UUID, UUID> withAccount, List<DocumentData.Item> documents) {
        List<Reads.CurrentGuardian> guardians = reads.guardians(p.id());
        List<UUID> ids = new ArrayList<>();
        ids.add(p.id());
        guardians.forEach(t -> ids.add(t.guardianId()));
        Map<UUID, String> statuses = appStates(ids, withAccount);
        List<RosterGuardian> seen = guardians.stream().map(t -> new RosterGuardian(t.guardianId(), t.name(), t.surnames(),
                t.relationship(), t.contactOrder(), t.rights(), "holder".equals(t.origin()), statuses.get(t.guardianId()))).toList();
        boolean adult = reads.adult(p.birthDate());
        HolderStatus holder = null;
        if (adult) {
            boolean confirmed = reads.holderOf(p.id()).isPresent()
                    && (guardians.isEmpty() || guardians.stream().anyMatch(t -> "holder".equals(t.origin())));
            holder = new HolderStatus(statuses.get(p.id()), confirmed);
        }
        return new Member(p.id(), p.name(), p.surnames(), reads.section(p.id()).orElse(null), adult, holder, seen,
                DocumentData.pending(documents), DocumentData.refusedConsents(documents));
    }

    /** active (with account), invitation-sent, invitation-rejected or not-invited. */
    private Map<UUID, String> appStates(List<UUID> people, Map<UUID, UUID> withAccount) {
        Map<UUID, String> r = new HashMap<>();
        Map<UUID, String> last = new HashMap<>();
        for (Invitations.View v : invitations.ofPeople(people)) {
            last.putIfAbsent(v.personId(), v.status());
        }
        for (UUID p : people) {
            String inv = last.get(p);
            r.put(p, withAccount.containsKey(p) ? "active"
                    : "submitted".equals(inv) ? "invitation-sent"
                    : "rejected".equals(inv) ? "invitation-rejected" : "not-invited");
        }
        return r;
    }

    private Map<UUID, UUID> accountsOf(List<UUID> people) {
        // The guardians' people too: all requested at once.
        Set<UUID> all = new HashSet<>(people);
        for (UUID p : people) {
            reads.guardians(p).forEach(t -> all.add(t.guardianId()));
        }
        return accounts.accountsOfPeople(all);
    }

    private List<ChangeDone> history(UUID member) {
        List<ChangeDone> r = new ArrayList<>();
        Map<UUID, Set<String>> previous = new HashMap<>();
        db.jdbc().sql("""
                select t.guardian_id, d.rights, d.origin, d.reason, d.actor_account_id, d.valid_from
                from guardian_rights d join guardianship t on t.id = d.guardianship_id
                where t.member_id = ? order by d.valid_from, d.id""")
                .param(member)
                .query((rs, n) -> {
                    UUID guardian = rs.getObject(1, UUID.class);
                    Set<String> after = Reads.rights(rs.getArray(2));
                    r.add(new ChangeDone(guardian, previous.getOrDefault(guardian, Set.of()), after, rs.getString(3),
                            rs.getString(4), rs.getObject(5, UUID.class), rs.getTimestamp(6).toInstant()));
                    previous.put(guardian, after);
                    return null;
                }).list();
        java.util.Collections.reverse(r);
        return r;
    }

    private void insertPerson(UUID id, String name, String surnames, LocalDate birth, Timestamp now) {
        db.jdbc().sql("""
                insert into person (id, tenant_id, name, surnames, birth_date, created_at, updated_at)
                values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?)""")
                .params(id, name.trim(), surnames.trim(), birth, now, now).update();
    }

    private static void validate(ManualRegistration a) {
        boolean ok = a.id() != null && a.sectionId() != null && a.birthDate() != null && text(a.name(), 80)
                && text(a.surnames(), 120) && a.guardians() != null && a.guardians().size() <= 4
                && a.guardians().stream().allMatch(t -> t.id() != null && !t.id().equals(a.id()) && text(t.name(), 80)
                        && text(t.surnames(), 120) && t.rights() != null);
        if (!ok) {
            throw new BusinessError("invalid-request", 400);
        }
    }

    private static boolean text(String s, int max) {
        return s != null && !s.isBlank() && s.length() <= max;
    }
}
