package app.mikraal.groups.internal;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Forbidden;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.EnrollmentManagement;
import app.mikraal.groups.api.Enrollments;
import app.mikraal.groups.api.Invitations;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.nio.charset.StandardCharsets;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Package 04. Applications in the kraal web. Each section coordinator sees and decides their section's; the
 * group coordinator, all of them, including those without a section. What they cannot see responds 404.
 */
class EnrollmentManagementJdbc implements EnrollmentManagement {

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final Applications applications;
    private final Accounts accounts;
    private final Permissions permissions;
    private final InvitationsJdbc invitations;
    private final ApplyNow apply;

    EnrollmentManagementJdbc(ModuleDb db, Outbox outbox, Reads reads, Applications applications, Accounts accounts,
                               Permissions permissions, InvitationsJdbc invitations, ApplyNow apply) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.applications = applications;
        this.accounts = accounts;
        this.permissions = permissions;
        this.invitations = invitations;
        this.apply = apply;
    }

    /** What the person can see and decide in the active group. */
    private record Scope(UUID account, Set<UUID> sections, boolean groupCoordinator) {
        boolean sees(Applications.Row f) {
            // Never submitted (a draft, or a draft withdrawn by the family): the kraal does not see it.
            return f.submitted() != null
                    && (f.sectionId() == null ? groupCoordinator : sections.contains(f.sectionId()));
        }
    }

    @Override
    public Inbox list(String status, UUID sectionId) {
        if (status != null && !Set.of("submitted", "waitlisted", "admitted", "rejected", "withdrawn").contains(status)) {
            throw new BusinessError("invalid-request", 400);
        }
        Scope a = scope();
        return db.tx().inGroup(() -> {
            Set<UUID> guardianAccounts = guardianAccounts();
            List<InboxItem> r = new ArrayList<>();
            for (Applications.Row f : applications.all("where submitted_at is not null order by submitted_at, id")) {
                if (a.sees(f) && (status == null || status.equals(f.status())) && (sectionId == null || sectionId.equals(f.sectionId()))) {
                    r.add(summary(f, guardianAccounts));
                }
            }
            return new Inbox(occupancy(a.sections()), r);
        });
    }

    @Override
    public Detail detail(UUID id) {
        Scope a = scope();
        return db.tx().inGroup(() -> detail(visible(a, applications.search(id))));
    }

    @Override
    public Detail admit(UUID id, Admission admission) {
        Scope a = scope();
        Admission ad = admission == null ? new Admission(false, null, Map.of()) : admission;
        Map<Integer, Set<String>> rights = new HashMap<>();
        (ad.rights() == null ? Map.<Integer, Set<String>>of() : ad.rights())
                .forEach((i, d) -> rights.put(i, Reads.validate(d)));
        List<EmailChannel.Email> emails = new ArrayList<>();
        UUID[] waiting = new UUID[2]; // applicant's person, member
        Set<String> expected = new HashSet<>(); // the applicant's relations with the member
        Detail r = db.tx().inGroup(() -> {
            Applications.Row f = visible(a, applications.block(id));
            if (EnrollmentStateMachine.FINAL_STATES.contains(f.status())) {
                throw new BusinessError("enrollment-already-decided", 409, Map.of("enrollmentStatus", f.status()));
            }
            EnrollmentStateMachine.check(f.status(), "admitted");
            if (rights.keySet().stream().anyMatch(i -> i < 0 || i >= f.guardians().size())) {
                throw new BusinessError("invalid-request", 400);
            }
            UUID section = Optional.ofNullable(ad.sectionId()).or(() -> Optional.ofNullable(f.sectionId()))
                    .orElseThrow(() -> new BusinessError("no-section", 409));
            applications.section(section).orElseThrow(Reads::notFound);
            if (!a.sections().contains(section)) {
                throw new Forbidden();
            }
            UUID round = applications.openRound().orElseThrow(() -> new BusinessError("conflict", 409));
            Occupancy occ = occupancy(Set.of(section)).get(0);
            if (occ.capacity() != null && occ.taken() >= occ.capacity() && !ad.confirmOverCapacity()) {
                throw new BusinessError("section-full", 409, Map.of("taken", occ.taken(), "capacity", occ.capacity()));
            }
            Timestamp now = reads.now();
            String group = invitations.groupName();
            UUID member = Ids.newId();
            insertPerson(member, f.name(), f.surnames(), f.birthDate(), now);
            db.jdbc().sql("""
                    insert into membership (id, tenant_id, person_id, section_id, round_id, role, valid_from)
                    values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, 'member', ?)""")
                    .params(Ids.newId(), member, section, round, now).update();
            boolean forMe = "self".equals(f.forWhom());
            UUID applicantPerson = forMe ? member : null;
            Set<String> applicantRights = Set.of();
            List<Invitations.Request> invite = new ArrayList<>();
            Map<UUID, UUID> ofOwnAccount = peopleWithAccount();
            UUID own = ofOwnAccount.entrySet().stream().filter(e -> e.getValue().equals(f.account())).map(Map.Entry::getKey)
                    .findFirst().orElse(null);
            int order = 1;
            for (int i = 0; i < f.guardians().size(); i++) {
                Enrollments.EnrolledGuardian t = f.guardians().get(i);
                if (forMe && t.isMe()) {
                    continue; // Someone enrolling themselves is not their own guardian.
                }
                UUID person = t.isMe() ? Optional.ofNullable(own).orElseGet(Ids::newId)
                        : siblingOf(own, t).orElseGet(Ids::newId);
                if (reads.person(person).isEmpty()) {
                    insertPerson(person, t.name(), t.surnames(), null, now);
                }
                Set<String> d = rights.getOrDefault(i, t.isMe() && !forMe ? Families.RIGHTS : Set.of());
                UUID guardianship = Ids.newId();
                db.jdbc().sql("""
                        insert into guardianship (id, tenant_id, guardian_id, member_id, relationship, contact_order, valid_from)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?)""")
                        .params(guardianship, person, member, t.relationship(), order++, now).update();
                db.jdbc().sql("""
                        insert into guardian_rights (id, tenant_id, guardianship_id, rights, origin, actor_account_id, valid_from)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, 'signup', ?, ?)""")
                        .params(Ids.newId(), guardianship, Reads.sort(d).toArray(String[]::new), a.account(), now).update();
                if (t.isMe()) {
                    applicantPerson = person;
                    applicantRights = d;
                } else if (t.email() != null && !ofOwnAccount.containsKey(person)) {
                    invite.add(new Invitations.Request(derived(id, "guardian/" + i), person, t.email()));
                }
            }
            outbox.publish(Event.of("groups.member-registered.v1", Map.of("memberId", member, "sectionId", section)));
            if (forMe) {
                db.jdbc().sql("""
                        insert into holdership (id, tenant_id, person_id, account_id, valid_from)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?)""")
                        .params(Ids.newId(), member, f.account(), now).update();
                outbox.publish(Event.of("groups.holder-linked.v1",
                        Map.of("accountId", f.account(), "personId", member, "sectionId", section)));
            } else {
                Map<String, Object> e = new HashMap<>();
                e.put("memberId", member);
                e.put("sectionId", section);
                e.put("rights", Reads.list(Reads.sort(applicantRights)));
                outbox.publish(Event.of("groups.guardian-linked.v1",
                        Map.of("accountId", f.account(), "personId", applicantPerson, "members", List.of(e))));
                if (f.memberEmail() != null && reads.adult(f.birthDate())) {
                    // Enrolled by the family at 18 or older: they act and the person is invited to create their account.
                    invite.add(new Invitations.Request(derived(id, "holder"), member, f.memberEmail()));
                }
            }
            for (Invitations.Request n : invite) {
                invitations.inviteWithin(n, a.account(), group, emails);
            }
            db.jdbc().sql("""
                    update enrollment_application set status = 'admitted', member_id = ?, section_id = ?, decided_at = ?,
                      decided_by = ? where id = ?""")
                    .params(member, section, now, a.account(), id).update();
            applications.bumpVersion(id, now);
            applications.closeInInbox(id);
            outbox.publish(Event.of("groups.enrollment-admitted.v1",
                    Map.of("enrollmentId", id, "memberId", member, "sectionId", section)));
            Applications.notify(emails, f.applicantEmail(), group);
            waiting[0] = applicantPerson;
            waiting[1] = member;
            expected.add(forMe ? Relations.HOLDER : Relations.GUARDIAN);
            applicantRights.forEach(d -> expected.add(Relations.ofRight(d)));
            return detail(applications.search(id).orElseThrow());
        });
        invitations.sendEmails(emails);
        // The family sees their daughter as soon as access applies the link; the response waits until it is done. The
        // account alone is not enough: with a sibling already in the group it was linked before.
        UUID familyAccount = db.tx().inGroup(() -> applications.search(id).orElseThrow().account());
        apply.to(() -> familyAccount.equals(accounts.accountsOfPeople(List.of(waiting[0])).get(waiting[0]))
                && permissions.can(a.account(), Relations.VIEW_IN_KRAAL, FgaObject.member(waiting[1]))
                && expected.stream().allMatch(x -> permissions.can(familyAccount, x, FgaObject.member(waiting[1]))));
        return r;
    }

    @Override
    public Detail wait(UUID id) {
        Scope a = scope();
        List<EmailChannel.Email> emails = new ArrayList<>();
        Detail r = db.tx().inGroup(() -> {
            Applications.Row f = visible(a, applications.block(id));
            decidable(f, "waitlisted");
            Timestamp now = reads.now();
            db.jdbc().sql("update enrollment_application set status = 'waitlisted', waitlisted_since = ? where id = ?").params(now, id).update();
            applications.bumpVersion(id, now);
            outbox.publish(Event.of("groups.enrollment-waitlisted.v1", Map.of("enrollmentId", id)));
            Applications.notify(emails, f.applicantEmail(), invitations.groupName());
            return detail(applications.search(id).orElseThrow());
        });
        invitations.sendEmails(emails);
        return r;
    }

    @Override
    public Detail reject(UUID id, String familyMessage, String internalNote) {
        if ((familyMessage != null && familyMessage.length() > 1000) || (internalNote != null && internalNote.length() > 2000)) {
            throw new BusinessError("invalid-request", 400);
        }
        Scope a = scope();
        List<EmailChannel.Email> emails = new ArrayList<>();
        Detail r = db.tx().inGroup(() -> {
            Applications.Row f = visible(a, applications.block(id));
            decidable(f, "rejected");
            Timestamp now = reads.now();
            db.jdbc().sql("""
                    update enrollment_application set status = 'rejected', family_message = ?, internal_note = ?, decided_at = ?,
                      decided_by = ? where id = ?""")
                    .params(empty(familyMessage), empty(internalNote), now, a.account(), id).update();
            applications.bumpVersion(id, now);
            applications.closeInInbox(id);
            outbox.publish(Event.of("groups.enrollment-rejected.v1", Map.of("enrollmentId", id)));
            Applications.notify(emails, f.applicantEmail(), invitations.groupName());
            return detail(applications.search(id).orElseThrow());
        });
        invitations.sendEmails(emails);
        return r;
    }

    @Override
    public void blockAccount(UUID applicationId) {
        UUID tenant = CurrentContext.tenantRequired();
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        permissions.require(account, Relations.COORDINATOR, FgaObject.group(tenant));
        db.tx().inGroup(() -> {
            Applications.Row f = applications.search(applicationId).filter(x -> x.submitted() != null)
                    .orElseThrow(Reads::notFound);
            db.jdbc().sql("""
                    insert into account_block (tenant_id, account_id, valid_from, actor_account_id)
                    values (nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?) on conflict do nothing""")
                    .params(f.account(), reads.now(), account).update();
        });
    }

    @Override
    public List<RequestView> linkRequests() {
        UUID tenant = CurrentContext.tenantRequired();
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        permissions.require(account, Relations.MANAGE_FAMILIES, FgaObject.group(tenant));
        return db.tx().inGroup(() -> db.jdbc().sql("""
                select v.id, v.name, v.surnames, v.birth_date, v.created_at,
                       (select p.id from person p join membership pe on pe.person_id = p.id and pe.role = 'member'
                        where lower(p.name) = lower(v.name) and lower(p.surnames) = lower(v.surnames)
                          and p.birth_date = v.birth_date and p.deleted_at is null limit 1)
                from link_request v where not v.discarded and v.handled_at is null order by v.created_at, v.id""")
                .query((rs, n) -> new RequestView(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getObject(4, LocalDate.class), rs.getTimestamp(5).toInstant(), rs.getObject(6, UUID.class))).list());
    }

    @Override
    public void handleRequest(UUID id) {
        UUID tenant = CurrentContext.tenantRequired();
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        permissions.require(account, Relations.MANAGE_FAMILIES, FgaObject.group(tenant));
        db.tx().inGroup(() -> {
            int n = db.jdbc().sql("update link_request set handled_at = coalesce(handled_at, ?), handled_by = coalesce(handled_by, ?) where id = ? and not discarded")
                    .params(reads.now(), account, id).update();
            if (n == 0) {
                throw Reads.notFound();
            }
        });
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    private Scope scope() {
        UUID tenant = CurrentContext.tenantRequired();
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        List<UUID> all = db.tx().inGroup(() -> db.jdbc().sql("select id from section order by min_age").query(UUID.class).list());
        Set<UUID> mine = new LinkedHashSet<>();
        for (UUID s : all) {
            if (permissions.can(account, Relations.MANAGE_ENROLLMENTS, FgaObject.section(s))) {
                mine.add(s);
            }
        }
        boolean group = permissions.can(account, Relations.COORDINATOR, FgaObject.group(tenant));
        if (mine.isEmpty() && !group) {
            throw new Forbidden();
        }
        return new Scope(account, mine, group);
    }

    private static Applications.Row visible(Scope a, Optional<Applications.Row> f) {
        return f.filter(a::sees).orElseThrow(Reads::notFound);
    }

    private static void decidable(Applications.Row f, String a) {
        if (EnrollmentStateMachine.FINAL_STATES.contains(f.status())) {
            throw new BusinessError("enrollment-already-decided", 409, Map.of("enrollmentStatus", f.status()));
        }
        EnrollmentStateMachine.check(f.status(), a);
    }

    /** Taken places (members with a current membership in the open round) and capacity of each section. */
    private List<Occupancy> occupancy(Set<UUID> sections) {
        Timestamp now = reads.now();
        List<Occupancy> r = new ArrayList<>();
        for (UUID s : sections) {
            r.add(db.jdbc().sql("""
                    select s.id, s.name, s.type, s.capacity,
                      (select count(*) from membership pe join round ro on ro.id = pe.round_id and ro.status = 'open'
                       where pe.section_id = s.id and pe.role = 'member' and pe.valid_from <= ? and (pe.valid_to is null or pe.valid_to > ?))
                    from section s where s.id = ?""")
                    .params(now, now, s)
                    .query((rs, n) -> new Occupancy(new Families.Section(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)),
                            rs.getInt(5), (Integer) rs.getObject(4))).single());
        }
        return r;
    }

    private InboxItem summary(Applications.Row f, Set<UUID> guardianAccounts) {
        List<String> notices = new ArrayList<>();
        if (!duplicates(f).isEmpty()) {
            notices.add("possible-duplicate");
        }
        if (f.siblings() != null || guardianAccounts.contains(f.account())) {
            notices.add("sibling-in-group");
        }
        if (reads.adult(f.birthDate())) {
            notices.add("adult");
        }
        return new InboxItem(f.id(), f.status(), f.forWhom(), f.name(), f.surnames(), f.birthDate(),
                applications.ageInRound(f.roundId(), f.birthDate()), applications.section(f.sectionId()).orElse(null),
                f.submitted(), f.waitlisted(), notices);
    }

    private Detail detail(Applications.Row f) {
        List<RequestedGuardian> guardians = new ArrayList<>();
        for (int i = 0; i < f.guardians().size(); i++) {
            Enrollments.EnrolledGuardian t = f.guardians().get(i);
            guardians.add(new RequestedGuardian(i, t.name(), t.surnames(), t.relationship(),
                    t.isMe() ? f.applicantEmail() : t.email(), t.isMe()));
        }
        return new Detail(summary(f, guardianAccounts()), f.siblings(), duplicates(f), guardians, f.contact(), f.memberEmail(),
                f.familyMessage(), f.internalNote(), f.memberId(), f.decided(), f.version());
    }

    /** Other live applications or people of the group with the same name, surnames and birth date. */
    private List<UUID> duplicates(Applications.Row f) {
        if (f.name() == null || f.birthDate() == null) {
            return List.of();
        }
        return db.jdbc().sql("""
                select id from enrollment_application where id <> ? and status not in ('draft', 'withdrawn', 'rejected')
                  and lower(name) = lower(?) and lower(surnames) = lower(?) and birth_date = ?
                union
                select id from person where lower(name) = lower(?) and lower(surnames) = lower(?) and birth_date = ?
                  and deleted_at is null and id is distinct from ?
                order by 1""")
                .params(f.id(), f.name(), f.surnames(), Date.valueOf(f.birthDate()), f.name(), f.surnames(),
                        Date.valueOf(f.birthDate()), f.memberId())
                .query(UUID.class).list();
    }

    private Set<UUID> guardianAccounts() {
        return new HashSet<>(peopleWithAccount().values());
    }

    /** Guardians and holders of the group with a linked account: person → account. */
    private Map<UUID, UUID> peopleWithAccount() {
        List<UUID> people = db.jdbc().sql("""
                select guardian_id from guardianship where valid_to is null union select person_id from holdership where valid_to is null""")
                .query(UUID.class).list();
        return people.isEmpty() ? Map.of() : accounts.accountsOfPeople(people);
    }

    /** When enrolling a sibling: the other guardian is already a person of the group if they match a guardian of the siblings. */
    private Optional<UUID> siblingOf(UUID applicant, Enrollments.EnrolledGuardian t) {
        if (applicant == null) {
            return Optional.empty();
        }
        for (UUID sibling : reads.membersOf(applicant)) {
            for (Reads.CurrentGuardian cg : reads.guardians(sibling)) {
                if (!cg.guardianId().equals(applicant) && cg.name().toLowerCase(Locale.ROOT).equals(t.name().trim().toLowerCase(Locale.ROOT))
                        && cg.surnames().toLowerCase(Locale.ROOT).equals(t.surnames().trim().toLowerCase(Locale.ROOT))) {
                    return Optional.of(cg.guardianId());
                }
            }
        }
        return Optional.empty();
    }

    private void insertPerson(UUID id, String name, String surnames, LocalDate birth, Timestamp now) {
        db.jdbc().sql("""
                insert into person (id, tenant_id, name, surnames, birth_date, created_at, updated_at)
                values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, ?, ?)""")
                .params(id, name.trim(), surnames.trim(), birth == null ? null : Date.valueOf(birth), now, now).update();
    }

    private static UUID derived(UUID application, String suffix) {
        return UUID.nameUUIDFromBytes((application + "/" + suffix).getBytes(StandardCharsets.UTF_8));
    }

    private static String empty(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
