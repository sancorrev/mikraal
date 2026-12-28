package app.mikraal.activities.internal;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Forbidden;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Relations;
import app.mikraal.activities.api.EmailAccounts;
import app.mikraal.groups.api.Groups;
import app.mikraal.platform.audit.Audit;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.email.EmailChannel;
import app.mikraal.platform.email.MailboxProvider;
import app.mikraal.platform.email.MailboxProviders;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.id.Ids;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Package 11. The group's own mailbox: connecting it, and sending the families' email from it.
 *
 * <p>Its credential is only ever read here, to send; it is encrypted by field with a key of the group and deleted the
 * moment the provider refuses it. No log nor error names the address, the code, the state nor the credential.
 */
class GroupMailbox implements EmailAccounts {

    private static final Logger LOG = LoggerFactory.getLogger(GroupMailbox.class);
    static final Duration TO_COMPLETE = Duration.ofMinutes(10);
    private static final String AUDITED = "group.email-account";
    private static final SecureRandom RANDOM = new SecureRandom();

    /** @param lost the connection that has just been lost, or null @param failure one that may pass, or null */
    record Result(boolean sent, UUID lost, RuntimeException failure) {
    }

    private record Row(String status, String provider, String address, UUID connection, byte[] credential, Instant connectedAt,
                       Instant disconnectedAt) {
    }

    private record Starting(String provider, UUID account, byte[] state, byte[] verifier, Instant expiresAt) {
    }

    private final ModuleDb db;
    private final MailboxProviders providers;
    private final FieldEncryption encryption;
    private final Permissions permissions;
    private final Groups groups;
    private final Audit audit;
    private final Clock clock;

    GroupMailbox(ModuleDb db, MailboxProviders providers, FieldEncryption encryption, Permissions permissions, Groups groups,
                 Audit audit, Clock clock) {
        this.db = db;
        this.providers = providers;
        this.encryption = encryption;
        this.permissions = permissions;
        this.groups = groups;
        this.audit = audit;
        this.clock = clock;
    }

    // --- Connecting it ----------------------------------------------------------------------------------------

    private UUID manager() {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        permissions.require(account, Relations.MANAGE_EMAIL_ACCOUNT, FgaObject.group(CurrentContext.tenantRequired()));
        return account;
    }

    @Override
    public Account mine() {
        manager();
        return view();
    }

    private Account view() {
        return db.tx().inGroup(this::row).map(r -> new Account(r.status(), r.provider(), r.address(), r.connectedAt(), r.disconnectedAt(),
                providers.names())).orElseGet(() -> new Account("none", null, null, null, null, providers.names()));
    }

    @Override
    public Start connect(String provider) {
        UUID account = manager();
        if (provider == null || !List.of("google", "microsoft", "local").contains(provider)) {
            throw new BusinessError("invalid-request", 400, Map.of("fields", List.of("provider")));
        }
        MailboxProvider p = providers.of(provider).orElseThrow(() -> new BusinessError("email-provider-not-available", 409));
        UUID tenant = CurrentContext.tenantRequired();
        String state = random();
        String verifier = random();
        Instant expires = clock.instant().plus(TO_COMPLETE);
        db.tx().inGroup(() -> db.jdbc().sql("""
                insert into group_email_account (tenant_id, starting_provider, starting_account_id, starting_state_sha256,
                  starting_verifier, starting_expires_at) values (?, ?, ?, ?, ?, ?)
                on conflict (tenant_id) do update set starting_provider = excluded.starting_provider,
                  starting_account_id = excluded.starting_account_id, starting_state_sha256 = excluded.starting_state_sha256,
                  starting_verifier = excluded.starting_verifier, starting_expires_at = excluded.starting_expires_at""")
                .params(tenant, provider, account, sha256(state), encryption.encrypt(tenant, verifier, location("starting_verifier", tenant)),
                        Timestamp.from(expires)).update());
        return new Start(p.authorizationUrl(state, Base64.getUrlEncoder().withoutPadding().encodeToString(sha256(verifier))), expires);
    }

    @Override
    public Account complete(String state, String code) {
        UUID account = manager();
        if (state == null || state.isBlank() || state.length() > 200 || code == null || code.isBlank() || code.length() > 4096) {
            throw new BusinessError("invalid-request", 400);
        }
        UUID tenant = CurrentContext.tenantRequired();
        record Done(String rejected, String provider, Row before) {
        }
        // The row is locked while the provider answers: the same state is not used twice. If it does not answer, nothing
        // is saved and it can be tried again.
        Done done = db.tx().inGroup(() -> {
            Starting s = db.jdbc().sql("""
                    select starting_provider, starting_account_id, starting_state_sha256, starting_verifier, starting_expires_at
                    from group_email_account where starting_state_sha256 is not null for update""")
                    .query((rs, n) -> new Starting(rs.getString(1), rs.getObject(2, UUID.class), rs.getBytes(3), rs.getBytes(4),
                            rs.getTimestamp(5).toInstant())).optional()
                    .filter(x -> x.account().equals(account) && MessageDigest.isEqual(x.state(), sha256(state))
                            && clock.instant().isBefore(x.expiresAt()))
                    .orElseThrow(() -> new BusinessError("email-connection-expired", 409));
            MailboxProvider p = providers.of(s.provider()).orElseThrow(() -> new BusinessError("email-provider-not-available", 409));
            Row before = row().orElseThrow();
            db.jdbc().sql("""
                    update group_email_account set starting_provider = null, starting_account_id = null, starting_state_sha256 = null,
                      starting_verifier = null, starting_expires_at = null""").update();
            MailboxProvider.Connection c;
            try {
                c = p.connect(code, encryption.decrypt(s.verifier(), location("starting_verifier", tenant)));
            } catch (MailboxProvider.Rejected e) {
                return new Done(e.reason(), s.provider(), null);
            } catch (MailboxProvider.Unavailable e) {
                LOG.warn("Could not connect the mailbox of a group: group={} provider={} reason={}", tenant, s.provider(), e.getMessage());
                throw new BusinessError("email-provider-unavailable", 503);
            }
            UUID connection = Ids.newId();
            db.jdbc().sql("""
                    update group_email_account set status = 'connected', provider = ?, address = ?, connection_id = ?, credential = ?,
                      connected_at = ?, connected_by = ?, disconnected_at = null""")
                    .params(s.provider(), c.address(), connection, encryption.encrypt(tenant, c.credential(), location("credential", connection)),
                            Timestamp.from(clock.instant()), account).update();
            // At Google, revoking the previous one of the same address would revoke this one too.
            boolean same = s.provider().equals(before.provider()) && c.address().equalsIgnoreCase(before.address());
            return new Done(null, s.provider(), same ? null : before);
        });
        if (done.rejected() != null) {
            throw new BusinessError("email-connection-rejected", 409, Map.of("reason", done.rejected()));
        }
        audit.register(AUDITED, "connect", null, done.provider());
        revoke(done.before());
        return view();
    }

    @Override
    public Account disconnect() {
        manager();
        Optional<Row> before = db.tx().inGroup(() -> {
            db.jdbc().sql("select 1 from group_email_account for update").query(Integer.class).optional();
            Optional<Row> r = row().filter(x -> !"none".equals(x.status()));
            db.jdbc().sql("""
                    update group_email_account set status = 'none', provider = null, address = null, connection_id = null, credential = null,
                      connected_at = null, connected_by = null, disconnected_at = null, starting_provider = null,
                      starting_account_id = null, starting_state_sha256 = null, starting_verifier = null, starting_expires_at = null""")
                    .update();
            return r;
        });
        before.ifPresent(r -> {
            audit.register(AUDITED, "disconnect", null, r.provider());
            revoke(r);
        });
        return view();
    }

    /** Outside any transaction: what is stored here is already gone, whatever the provider answers. */
    private void revoke(Row before) {
        if (before != null && before.credential() != null) {
            providers.of(before.provider()).ifPresent(p -> p.revoke(credential(before)));
        }
    }

    // --- Sending ----------------------------------------------------------------------------------------------

    /**
     * Inside the transaction of the queue. Not sent and with nothing else: the group has no mailbox, or it has just lost
     * it, and mikraal's address has to do.
     */
    Result send(EmailChannel.Email email) {
        Optional<Row> connected = row().filter(r -> "connected".equals(r.status()));
        if (connected.isEmpty()) {
            return new Result(false, null, null);
        }
        Row r = connected.get();
        UUID tenant = CurrentContext.tenantRequired();
        try {
            MailboxProvider p = providers.of(r.provider())
                    .orElseThrow(() -> new MailboxProvider.Unavailable("not set up"));
            String name = groups.name(tenant).orElse("");
            String credential = credential(r);
            try {
                p.send(access(p, r, credential).token(), r.address(), name, email);
            } catch (MailboxProvider.AccessRefused e) {
                // The access may have been cut short: once more with a new one.
                p.forget(credential);
                String now = row().map(this::credential).orElse(credential);
                p.forget(now);
                p.send(access(p, r, now).token(), r.address(), name, email);
            }
            return new Result(true, null, null);
        } catch (MailboxProvider.Disconnected | MailboxProvider.AccessRefused e) {
            return new Result(false, lost(r) ? r.connection() : null, null);
        } catch (RuntimeException e) {
            return new Result(false, null, e);
        }
    }

    /** A credential that was renewed is saved at once: the old one may no longer work. */
    private MailboxProvider.Access access(MailboxProvider p, Row r, String credential) {
        MailboxProvider.Access a = p.access(credential);
        if (a.renewedCredential() != null) {
            db.jdbc().sql("update group_email_account set credential = ? where connection_id = ? and status = 'connected'")
                    .params(encryption.encrypt(CurrentContext.tenantRequired(), a.renewedCredential(), location("credential", r.connection())),
                            r.connection()).update();
        }
        return a;
    }

    /** False if someone connected another in the meantime, or another instance already saw it. */
    private boolean lost(Row r) {
        boolean first = db.jdbc().sql("""
                update group_email_account set status = 'disconnected', credential = null, disconnected_at = ?
                where connection_id = ? and status = 'connected'""")
                .params(Timestamp.from(clock.instant()), r.connection()).update() > 0;
        if (first) {
            LOG.warn("The provider no longer accepts the mailbox of a group: group={} provider={}", CurrentContext.tenantRequired(), r.provider());
        }
        return first;
    }

    boolean stillDisconnected(UUID connection) {
        return row().filter(r -> "disconnected".equals(r.status()) && connection.equals(r.connection())).isPresent();
    }

    // --- Rows and secrets -------------------------------------------------------------------------------------

    /** The group's only one (RLS). */
    private Optional<Row> row() {
        return db.jdbc().sql("""
                select status, provider, address, connection_id, credential, connected_at, disconnected_at from group_email_account""")
                .query((rs, n) -> new Row(rs.getString(1), rs.getString(2), rs.getString(3), rs.getObject(4, UUID.class), rs.getBytes(5),
                        rs.getTimestamp(6) == null ? null : rs.getTimestamp(6).toInstant(),
                        rs.getTimestamp(7) == null ? null : rs.getTimestamp(7).toInstant())).optional();
    }

    private String credential(Row r) {
        return encryption.decrypt(r.credential(), location("credential", r.connection()));
    }

    private static FieldEncryption.Location location(String column, UUID row) {
        return new FieldEncryption.Location("group_email_account", column, row);
    }

    private static String random() {
        byte[] b = new byte[32];
        RANDOM.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    private static byte[] sha256(String s) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
