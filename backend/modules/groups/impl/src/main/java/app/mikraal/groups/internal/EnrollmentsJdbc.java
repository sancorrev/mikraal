package app.mikraal.groups.internal;

import app.mikraal.access.api.Forbidden;
import app.mikraal.groups.api.Families;
import app.mikraal.groups.api.Enrollments;
import app.mikraal.platform.context.RequestMemo;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Period;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Package 04. Enrollment applications as seen by the account that submits them. The group always comes from
 * {@link ApplicantAccess}; inside, every query also filters by account.
 */
class EnrollmentsJdbc implements Enrollments {

    static final int OPEN_PER_ACCOUNT = 5;
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]{1,64}@[^@\\s]{1,189}\\.[^@\\s]{2,}$");
    private static final Pattern PHONE = Pattern.compile("^\\+?[0-9 ]{9,20}$");

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final Applications applications;
    private final ApplicantAccess access;
    private final InvitationsJdbc invitations;

    EnrollmentsJdbc(ModuleDb db, Outbox outbox, Reads reads, Applications applications, ApplicantAccess access,
                      InvitationsJdbc invitations) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.applications = applications;
        this.access = access;
        this.invitations = invitations;
    }

    /** The account's applications, {@code {application, group}}: an index without a group, the same from inside any of them. */
    static List<UUID[]> inbox(ModuleDb db, UUID account) {
        return RequestMemo.of(List.of("groups.inbox", account), () -> db.tx().withoutGroup(() -> db.jdbc().sql("""
                select application_id, tenant_id from application_inbox where account_id = ? order by created_at desc, application_id""")
                .param(account).query((rs, n) -> new UUID[] {rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)}).list()));
    }

    @Override
    public List<Application> mine() {
        UUID account = account();
        List<Application> r = new ArrayList<>();
        for (UUID[] b : inbox(db, account)) {
            access.inGroup(account, b[1], () -> theirs(account, b[0]).map(this::view)).ifPresent(r::add);
        }
        return r;
    }

    @Override
    public Application mine(UUID id) {
        UUID account = account();
        UUID tenant = access.groupOfApplication(account, id);
        return access.inGroup(account, tenant, () -> view(theirs(account, id).orElseThrow(Reads::notFound)));
    }

    @Override
    public Application save(Draft b, String emailVerified) {
        UUID account = account();
        String email = InvitationsJdbc.normalize(emailVerified);
        validate(b);
        Optional<UUID> alreadyIn = db.tx().withoutGroup(() -> db.jdbc().sql("select tenant_id from application_inbox where application_id = ? and account_id = ?")
                .params(b.id(), account).query(UUID.class).optional());
        UUID tenant = alreadyIn.orElseGet(() -> access.groupToApply(b.groupId(), b.linkCode()));
        if (alreadyIn.isPresent() && !tenant.equals(b.groupId())) {
            throw new BusinessError("conflict", 409);
        }
        return access.inGroup(account, tenant, () -> {
            reads.block(account);
            notBlocked(account);
            Timestamp now = reads.now();
            Optional<Applications.Row> existing = applications.block(b.id());
            if (existing.isPresent()) {
                Applications.Row f = existing.get();
                if (!f.account().equals(account)) {
                    throw new BusinessError("conflict", 409);
                }
                if (!"draft".equals(f.status())) {
                    throw new BusinessError("transition-not-allowed", 409, Map.of("enrollmentStatus", f.status()));
                }
                db.jdbc().sql("""
                        update enrollment_application set for_whom = ?, name = ?, surnames = ?, birth_date = ?, siblings = ?,
                          guardians = cast(? as jsonb), emergency_contact = cast(? as jsonb), member_email = ?
                        where id = ?""")
                        .params(data(b, b.id())).update();
                applications.bumpVersion(b.id(), now);
            } else {
                UUID round = enrollmentOpen().orElseThrow(() -> new BusinessError("enrollment-closed", 409));
                int open = db.jdbc().sql("select count(*) from application_inbox where account_id = ? and open")
                        .param(account).query(Integer.class).single();
                if (open >= OPEN_PER_ACCOUNT) {
                    throw new BusinessError("application-limit-reached", 429, Map.of("limit", OPEN_PER_ACCOUNT));
                }
                db.jdbc().sql("""
                        insert into enrollment_application (id, tenant_id, account_id, applicant_email, for_whom, status, round_id,
                          created_at, updated_at)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, 'draft', ?, ?, ?)""")
                        .params(b.id(), account, email, b.forWhom(), round, now, now).update();
                db.jdbc().sql("""
                        update enrollment_application set for_whom = ?, name = ?, surnames = ?, birth_date = ?, siblings = ?,
                          guardians = cast(? as jsonb), emergency_contact = cast(? as jsonb), member_email = ?
                        where id = ?""")
                        .params(data(b, b.id())).update();
                db.jdbc().sql("""
                        insert into application_inbox (application_id, tenant_id, account_id, open, created_at)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, true, ?)""")
                        .params(b.id(), account, now).update();
            }
            return view(theirs(account, b.id()).orElseThrow());
        });
    }

    @Override
    public Application submit(UUID id) {
        UUID account = account();
        UUID tenant = access.groupOfApplication(account, id);
        Application r = access.inGroup(account, tenant, () -> {
            Applications.Row f = applications.block(id).filter(x -> x.account().equals(account)).orElseThrow(Reads::notFound);
            if (Set.of("submitted", "waitlisted").contains(f.status())) {
                return view(f); // Tapping twice, or retrying without coverage: the same application.
            }
            EnrollmentStateMachine.check(f.status(), "submitted");
            notBlocked(account);
            UUID round = enrollmentOpen().orElseThrow(() -> new BusinessError("enrollment-closed", 409));
            complete(f);
            Timestamp now = reads.now();
            Optional<Families.Section> section = applications.sectionForAge(applications.ageInRound(round, f.birthDate()));
            String status = section.isPresent() ? "submitted" : "waitlisted";
            db.jdbc().sql("""
                    update enrollment_application set status = ?, round_id = ?, section_id = ?, submitted_at = ?,
                      waitlisted_since = ?
                    where id = ?""")
                    .params(status, round, section.map(Families.Section::id).orElse(null), now,
                            "waitlisted".equals(status) ? now : null, id).update();
            applications.bumpVersion(id, now);
            if (section.isPresent()) {
                outbox.publish(Event.of("groups.enrollment-submitted.v1", Map.of("enrollmentId", id, "sectionId", section.get().id())));
            } else {
                outbox.publish(Event.of("groups.enrollment-waitlisted.v1", Map.of("enrollmentId", id)));
            }
            return view(theirs(account, id).orElseThrow());
        });
        return r;
    }

    @Override
    public Application withdraw(UUID id) {
        UUID account = account();
        UUID tenant = access.groupOfApplication(account, id);
        return access.inGroup(account, tenant, () -> {
            Applications.Row f = applications.block(id).filter(x -> x.account().equals(account)).orElseThrow(Reads::notFound);
            if ("withdrawn".equals(f.status())) {
                return view(f);
            }
            EnrollmentStateMachine.check(f.status(), "withdrawn");
            Timestamp now = reads.now();
            db.jdbc().sql("update enrollment_application set status = 'withdrawn', decided_at = ?, decided_by = ? where id = ?")
                    .params(now, account, id).update();
            applications.bumpVersion(id, now);
            applications.closeInInbox(id);
            return view(theirs(account, id).orElseThrow());
        });
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    private static UUID account() {
        return CurrentContext.accountId().orElseThrow(Forbidden::new);
    }

    private Optional<Applications.Row> theirs(UUID account, UUID id) {
        return applications.search(id).filter(f -> f.account().equals(account));
    }

    /** Enrollment open: verified group, enrollment open and an open round. Returns the round. */
    private Optional<UUID> enrollmentOpen() {
        boolean open = db.jdbc().sql("""
                select verified and enrollment_open from scout_group where id = nullif(current_setting('app.tenant_id', true), '')::uuid""")
                .query(Boolean.class).single();
        return open ? applications.openRound() : Optional.empty();
    }

    private void notBlocked(UUID account) {
        if (db.jdbc().sql("select count(*) from account_block where account_id = ?").param(account).query(Integer.class).single() > 0) {
            throw new BusinessError("applications-not-accepted", 403);
        }
    }

    private Object[] data(Draft b, UUID id) {
        MemberData e = b.member() == null ? new MemberData(null, null, null, null) : b.member();
        return new Object[] {b.forWhom(), trim(e.name()), trim(e.surnames()),
                e.birthDate() == null ? null : Date.valueOf(e.birthDate()), trim(e.siblingsInGroup()),
                applications.guardiansJson(b.guardians()), applications.contactJson(b.emergencyContact()),
                b.memberEmail() == null ? null : b.memberEmail().trim().toLowerCase(java.util.Locale.ROOT), id};
    }

    private static String trim(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    /** Draft format: it can be half done, but whatever it brings must be valid. */
    private static void validate(Draft b) {
        boolean ok = b.id() != null && b.groupId() != null && b.forWhom() != null && Set.of("child", "self").contains(b.forWhom());
        MemberData e = b.member();
        if (ok && e != null) {
            ok = lengthy(e.name(), 80) && lengthy(e.surnames(), 120) && lengthy(e.siblingsInGroup(), 200);
        }
        List<EnrolledGuardian> t = b.guardians() == null ? List.of() : b.guardians();
        ok = ok && t.size() <= 4 && t.stream().filter(EnrolledGuardian::isMe).count() <= 1
                && t.stream().allMatch(x -> PublicProfiles.text(x.name(), 80) && PublicProfiles.text(x.surnames(), 120)
                        && lengthy(x.relationship(), 40) && (x.email() == null || EMAIL.matcher(x.email().trim()).matches()));
        Contact c = b.emergencyContact();
        ok = ok && (c == null || (PublicProfiles.text(c.name(), 120) && c.phone() != null && PHONE.matcher(c.phone()).matches()));
        ok = ok && (b.memberEmail() == null || EMAIL.matcher(b.memberEmail().trim()).matches());
        if (!ok) {
            throw new BusinessError("invalid-request", 400);
        }
    }

    private static boolean lengthy(String s, int max) {
        return s == null || s.length() <= max;
    }

    /** What is needed to decide. No health data or documents. */
    private void complete(Applications.Row f) {
        List<String> missing = new ArrayList<>();
        if (f.name() == null) {
            missing.add("member.name");
        }
        if (f.surnames() == null) {
            missing.add("member.surnames");
        }
        if (f.birthDate() == null || f.birthDate().isAfter(reads.today())) {
            missing.add("member.birthDate");
        }
        if ("child".equals(f.forWhom()) && f.applicant().isEmpty()) {
            missing.add("guardians");
        }
        if ("self".equals(f.forWhom()) && f.contact() == null) {
            missing.add("emergencyContact");
        }
        if (!missing.isEmpty()) {
            throw new BusinessError("enrollment-incomplete", 400, Map.of("fields", missing));
        }
        if ("self".equals(f.forWhom()) && Period.between(f.birthDate(), reads.today()).getYears() < 18) {
            throw new BusinessError("not-yet-adult", 409);
        }
    }

    private Application view(Applications.Row f) {
        Optional<Families.Section> section = f.sectionId() != null ? applications.section(f.sectionId())
                : "draft".equals(f.status()) && f.birthDate() != null
                        ? applications.sectionForAge(applications.ageInRound(f.roundId(), f.birthDate()))
                        : Optional.empty();
        return new Application(f.id(), f.tenant(), invitations.groupName(), f.forWhom(), f.status(), f.member(),
                applications.roundName(f.roundId()), section.orElse(null), f.guardians(), f.contact(), f.memberEmail(),
                "rejected".equals(f.status()) ? f.familyMessage() : null, f.submitted(), f.waitlisted(), f.decided(), f.version());
    }
}
