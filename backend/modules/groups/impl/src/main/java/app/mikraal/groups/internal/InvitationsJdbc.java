package app.mikraal.groups.internal;

import app.mikraal.access.api.EmailNotVerified;
import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.access.api.Forbidden;
import app.mikraal.groups.api.Invitations;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.language.Language;
import app.mikraal.platform.language.TextCatalog;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.Outbox;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Package 03. Single-use invitations. The account finds its own by the hash of its verified email in
 * {@code groups.invitation_inbox} (S33), and everything else (reading it, accepting it) happens inside the
 * invitation's group, with RLS and with the account as actor.
 */
class InvitationsJdbc implements Invitations {

    private static final Logger LOG = LoggerFactory.getLogger(InvitationsJdbc.class);
    private static final String CATALOG = "invitation";
    static final Duration VALIDITY = Duration.ofDays(14);

    private record Row(UUID id, UUID tenant, UUID person, String type, String email, String status, Instant created,
                        Instant expires) {
    }

    private final ModuleDb db;
    private final Outbox outbox;
    private final Reads reads;
    private final Accounts accounts;
    private final Permissions permissions;
    private final EmailChannel email;
    private final TextCatalog texts;
    private final FamilyAppLinks links;
    private final ApplyNow apply;

    InvitationsJdbc(ModuleDb db, Outbox outbox, Reads reads, Accounts accounts, Permissions permissions, EmailChannel email,
                     TextCatalog texts, FamilyAppLinks links, ApplyNow apply) {
        this.db = db;
        this.outbox = outbox;
        this.reads = reads;
        this.accounts = accounts;
        this.permissions = permissions;
        this.email = email;
        this.texts = texts;
        this.links = links;
        this.apply = apply;
    }

    // --- Family ---------------------------------------------------------------------------------------------

    @Override
    public List<Pending> mine(String emailVerified) {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        String mine = normalize(emailVerified);
        byte[] hash = sha256(mine);
        List<UUID[]> inbox = CurrentContext.with(Context.ofAccount(account, null), () -> db.tx().withoutGroupNew(() ->
                db.jdbc().sql("select invitation_id, tenant_id from invitation_inbox where email_sha256 = ? order by invitation_id")
                        .param(hash).query((rs, n) -> new UUID[] {rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)}).list()));
        List<Pending> r = new ArrayList<>();
        for (UUID[] b : inbox) {
            // Inside the invitation's group, with RLS: only the names of the people it links to.
            inGroup(account, b[1], () -> db.tx().inGroupNew(() -> search(b[0])
                    .filter(f -> "submitted".equals(status(f)) && f.email().equals(mine))
                    .map(f -> new Pending(f.id(), f.tenant(), groupName(), f.type(), peopleOf(f), f.expires()))))
                    .ifPresent(r::add);
        }
        r.sort(java.util.Comparator.comparing(Pending::expiresIn));
        return r;
    }

    @Override
    public Accepted accept(UUID invitationId, String emailVerified) {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        Row f = locate(account, invitationId, emailVerified);
        Accepted accepted = inGroup(account, f.tenant(), () -> db.tx().inGroupNew(() -> {
            Row current = block(invitationId);
            checkUsable(current);
            Reads.Person person = reads.personOrError(current.person());
            if ("holder".equals(current.type()) && !reads.adult(person.birthDate())) {
                throw new BusinessError("not-yet-adult", 409);
            }
            UUID alreadyLinked = accounts.accountsOfPeople(List.of(current.person())).get(current.person());
            if (alreadyLinked != null && !alreadyLinked.equals(account)) {
                throw new BusinessError("conflict", 409);
            }
            Timestamp now = reads.now();
            db.jdbc().sql("update invitation set status = 'accepted', account_id = ?, decided_at = ? where id = ?")
                    .params(account, now, invitationId).update();
            if ("holder".equals(current.type())) {
                db.jdbc().sql("""
                        insert into holdership (id, tenant_id, person_id, account_id, valid_from)
                        values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?) on conflict do nothing""")
                        .params(app.mikraal.platform.id.Ids.newId(), current.person(), account, now).update();
                Map<String, Object> data = new HashMap<>();
                data.put("accountId", account);
                data.put("personId", current.person());
                data.put("sectionId", reads.section(current.person()).map(s -> s.id()).orElse(null));
                outbox.publish(Event.of("groups.holder-linked.v1", data));
            } else {
                List<Map<String, Object>> members = new ArrayList<>();
                for (UUID member : reads.membersOf(current.person())) {
                    Map<String, Object> e = new HashMap<>();
                    e.put("memberId", member);
                    e.put("sectionId", reads.section(member).map(s -> s.id()).orElse(null));
                    e.put("rights", reads.guardians(member).stream().filter(t -> t.guardianId().equals(current.person()))
                            .findFirst().map(t -> Reads.list(t.rights())).orElse(List.of()));
                    members.add(e);
                }
                outbox.publish(Event.of("groups.guardian-linked.v1",
                        Map.of("accountId", account, "personId", current.person(), "members", members)));
            }
            return new Accepted(current.tenant(), current.type());
        }));
        // The children appear as soon as access links the account: we wait here so the app sees them on return.
        inGroup(account, f.tenant(), () -> {
            apply.to(() -> account.equals(accounts.accountsOfPeople(List.of(f.person())).get(f.person())));
            return null;
        });
        return accepted;
    }

    @Override
    public void reject(UUID invitationId, String emailVerified) {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        Row f = locate(account, invitationId, emailVerified);
        inGroup(account, f.tenant(), () -> db.tx().inGroupNew(() -> {
            checkUsable(block(invitationId));
            db.jdbc().sql("update invitation set status = 'rejected', decided_at = ? where id = ?")
                    .params(reads.now(), invitationId).update();
            return null;
        }));
    }

    // --- Kraal -----------------------------------------------------------------------------------------------

    @Override
    public List<View> invite(List<Request> newOnes) {
        UUID tenant = CurrentContext.tenantRequired();
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        permissions.require(account, Relations.MANAGE_FAMILIES, FgaObject.group(tenant));
        List<View> done = new ArrayList<>();
        List<EmailChannel.Email> emails = new ArrayList<>();
        db.tx().inGroup(() -> {
            String group = groupName();
            for (Request n : newOnes) {
                done.add(inviteWithin(n, account, group, emails));
            }
        });
        sendEmails(emails);
        return done;
    }

    /**
     * Creates an invitation inside the caller's transaction, without checking permissions: the caller does
     * (invite, or the admission of an enrollment). The email is added to {@code emails} to be sent on commit.
     */
    View inviteWithin(Request n, UUID actor, String group, List<EmailChannel.Email> emails) {
        String forWhom = normalize(n.email());
        reads.block(n.id());
        reads.block(n.personId());
        Optional<Row> existing = search(n.id());
        if (existing.isPresent()) {
            // Retry with the same id: idempotent.
            return view(existing.get());
        }
        reads.personOrError(n.personId());
        String type = reads.isMember(n.personId()) ? "holder"
                : !reads.membersOf(n.personId()).isEmpty() ? "guardian" : null;
        if (type == null || accounts.accountsOfPeople(List.of(n.personId())).containsKey(n.personId())) {
            // Neither guardian nor member, or already has a linked account: nothing to invite.
            throw new BusinessError("conflict", 409);
        }
        Timestamp now = reads.now();
        // Resend: the pending one is cancelled and another is created, with the corrected address if needed.
        db.jdbc().sql("update invitation set status = 'cancelled', decided_at = ? where person_id = ? and status = 'submitted'")
                .params(now, n.personId()).update();
        db.jdbc().sql("""
                insert into invitation (id, tenant_id, person_id, type, email, status, created_at, expires_at, actor_account_id)
                values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?, ?, ?, 'submitted', ?, ?, ?)""")
                .params(n.id(), n.personId(), type, forWhom, now, Timestamp.from(now.toInstant().plus(VALIDITY)), actor)
                .update();
        db.jdbc().sql("""
                insert into invitation_inbox (invitation_id, tenant_id, email_sha256)
                values (?, nullif(current_setting('app.tenant_id', true), '')::uuid, ?)""")
                .params(n.id(), sha256(forWhom)).update();
        // The recipient may not have an account yet: Spanish, the reference language.
        emails.add(new EmailChannel.Email(forWhom, texts.text(CATALOG, "subject", Language.ES_ES),
                texts.text(CATALOG, "body", Language.ES_ES, group, links.invitation(n.id()))));
        return view(search(n.id()).orElseThrow());
    }

    /** The email goes out after commit. If it fails, the invitation stays pending and can be resent. */
    void sendEmails(List<EmailChannel.Email> emails) {
        for (EmailChannel.Email c : emails) {
            try {
                email.send(c);
            } catch (RuntimeException e) {
                LOG.error("ALERT could not send an email: {}", e.getClass().getSimpleName());
            }
        }
    }

    @Override
    public void cancel(UUID invitationId) {
        UUID tenant = CurrentContext.tenantRequired();
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        permissions.require(account, Relations.MANAGE_FAMILIES, FgaObject.group(tenant));
        db.tx().inGroup(() -> {
            Row f = search(invitationId).orElseThrow(Reads::notFound);
            if (!"submitted".equals(f.status())) {
                throw new BusinessError("conflict", 409);
            }
            db.jdbc().sql("update invitation set status = 'cancelled', decided_at = ? where id = ?")
                    .params(reads.now(), invitationId).update();
        });
    }

    /** Invitations of some people of the active group, with the status already computed (expired if past the deadline). */
    List<View> ofPeople(List<UUID> people) {
        if (people.isEmpty()) {
            return List.of();
        }
        return db.jdbc().sql(SELECT + " where person_id = any(?) order by created_at desc")
                .param(people.toArray(UUID[]::new)).query(InvitationsJdbc::row).list().stream().map(this::view).toList();
    }

    // --- Helpers ----------------------------------------------------------------------------------------------

    private static final String SELECT = "select id, tenant_id, person_id, type, email, status, created_at, expires_at from invitation";

    /** Finds the invitation by its id and explains if it belongs to another email, without saying which. */
    private Row locate(UUID account, UUID invitationId, String emailVerified) {
        String mine = normalize(emailVerified);
        Object[] b = CurrentContext.with(Context.ofAccount(account, null), () -> db.tx().withoutGroupNew(() ->
                db.jdbc().sql("select tenant_id, email_sha256 from invitation_inbox where invitation_id = ?").param(invitationId)
                        .query((rs, n) -> new Object[] {rs.getObject(1, UUID.class), rs.getBytes(2)}).optional()))
                .orElseThrow(Reads::notFound);
        if (!java.security.MessageDigest.isEqual((byte[]) b[1], sha256(mine))) {
            throw new BusinessError("invitation-for-another-email", 403);
        }
        return inGroup(account, (UUID) b[0], () -> db.tx().inGroupNew(() -> search(invitationId)))
                .orElseThrow(Reads::notFound);
    }

    private void checkUsable(Row f) {
        switch (status(f)) {
            case "submitted" -> { }
            case "accepted", "rejected" -> throw new BusinessError("invitation-used", 409);
            case "cancelled" -> throw new BusinessError("invitation-cancelled", 410);
            default -> throw new BusinessError("invitation-expired", 410);
        }
    }

    private String status(Row f) {
        return "submitted".equals(f.status()) && !f.expires().isAfter(reads.now().toInstant()) ? "expired" : f.status();
    }

    private View view(Row f) {
        return new View(f.id(), f.person(), f.email(), status(f), f.created(), f.expires());
    }

    private Row block(UUID id) {
        return db.jdbc().sql(SELECT + " where id = ? for update").param(id).query(InvitationsJdbc::row).optional()
                .orElseThrow(Reads::notFound);
    }

    private Optional<Row> search(UUID id) {
        return db.jdbc().sql(SELECT + " where id = ?").param(id).query(InvitationsJdbc::row).optional();
    }

    private List<NamedPerson> peopleOf(Row f) {
        List<UUID> ids = "holder".equals(f.type()) ? List.of(f.person()) : reads.membersOf(f.person());
        return ids.stream().map(reads::person).flatMap(Optional::stream)
                .map(p -> new NamedPerson(p.id(), p.name(), p.surnames())).toList();
    }

    String groupName() {
        return db.jdbc().sql("select name from scout_group where id = nullif(current_setting('app.tenant_id', true), '')::uuid")
                .query(String.class).single();
    }

    /**
     * Works in the invitation's group with the account as actor, even if it is not its active group yet: it is its own
     * invitation, addressed to its verified email (S33).
     */
    private <T> T inGroup(UUID account, UUID tenant, java.util.function.Supplier<T> action) {
        return CurrentContext.with(Context.ofAccount(account, tenant).onBehalfOf("invitation"), action);
    }

    static byte[] sha256(String normalizedEmail) {
        try {
            return java.security.MessageDigest.getInstance("SHA-256")
                    .digest(normalizedEmail.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    static String normalize(String email) {
        if (email == null || email.isBlank()) {
            throw new EmailNotVerified();
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private static Row row(ResultSet rs, int n) throws SQLException {
        return new Row(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class), rs.getString(4),
                rs.getString(5), rs.getString(6), rs.getTimestamp(7).toInstant(), rs.getTimestamp(8).toInstant());
    }
}
