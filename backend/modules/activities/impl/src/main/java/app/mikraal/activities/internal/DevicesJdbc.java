package app.mikraal.activities.internal;

import app.mikraal.access.api.Forbidden;
import app.mikraal.activities.api.Devices;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.errors.BusinessError;
import app.mikraal.platform.outbox.AccountEventConsumer;
import app.mikraal.platform.outbox.AccountEventReceived;
import app.mikraal.platform.push.P256;
import app.mikraal.platform.push.PushChannel;
import app.mikraal.platform.push.PushEndpoints;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Package 11. The browsers each account receives push on. {@code device} is protected by account (RLS);
 * {@code device_endpoint_owner} says which account has each subscription now, so a phone that changed hands stops getting
 * the previous person's.
 */
class DevicesJdbc implements Devices, AccountEventConsumer {

    static final int MAX_PER_ACCOUNT = 10;

    record Device(UUID id, PushChannel.Subscription subscription) {
    }

    private final ModuleDb db;
    private final PushEndpoints endpoints;
    private final Clock clock;

    DevicesJdbc(ModuleDb db, PushEndpoints endpoints, Clock clock) {
        this.db = db;
        this.endpoints = endpoints;
        this.clock = clock;
    }

    @Override
    public void register(UUID id, String endpoint, String p256dh, String auth) {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        List<String> wrong = new ArrayList<>();
        if (!endpoints.allows(endpoint)) {
            wrong.add("endpoint");
        }
        if (!P256.isPublicKey(p256dh)) {
            wrong.add("keys.p256dh");
        }
        if (!P256.isAuth(auth)) {
            wrong.add("keys.auth");
        }
        if (!wrong.isEmpty()) {
            throw new BusinessError("invalid-request", 400, Map.of("fields", wrong));
        }
        byte[] hash = sha256(endpoint);
        Timestamp now = Timestamp.from(clock.instant());
        UUID previous = db.tx().withoutGroup(() -> {
            db.jdbc().sql("select pg_advisory_xact_lock(hashtextextended(?, 0))").param("devices/" + account)
                    .query((rs, n) -> 1).list();
            // The same subscription under another id (the app lost its own), and this device's previous one.
            db.jdbc().sql("delete from device where endpoint_sha256 = ? and id <> ?").params(hash, id).update();
            db.jdbc().sql("""
                    delete from device_endpoint_owner o using device d
                    where d.id = ? and d.endpoint_sha256 <> ? and o.endpoint_sha256 = d.endpoint_sha256 and o.account_id = d.account_id""")
                    .params(id, hash).update();
            db.jdbc().sql("""
                    insert into device (account_id, id, endpoint, p256dh, auth, endpoint_sha256, registered_at)
                    values (?, ?, ?, ?, ?, ?, ?)
                    on conflict (account_id, id) do update set endpoint = excluded.endpoint, p256dh = excluded.p256dh,
                      auth = excluded.auth, endpoint_sha256 = excluded.endpoint_sha256, registered_at = excluded.registered_at""")
                    .params(account, id, endpoint, p256dh, auth, hash, now).update();
            UUID owner = db.jdbc().sql("select account_id from device_endpoint_owner where endpoint_sha256 = ? and account_id <> ? for update")
                    .params(hash, account).query(UUID.class).optional().orElse(null);
            db.jdbc().sql("""
                    insert into device_endpoint_owner (endpoint_sha256, account_id, device_id, taken_at) values (?, ?, ?, ?)
                    on conflict (endpoint_sha256) do update set account_id = excluded.account_id, device_id = excluded.device_id,
                      taken_at = excluded.taken_at""")
                    .params(hash, account, id, now).update();
            db.jdbc().sql("select id from device where id <> ? order by registered_at desc, id offset ?")
                    .params(id, MAX_PER_ACCOUNT - 1).query(UUID.class).list().forEach(old -> delete(account, old));
            return owner;
        });
        if (previous != null) {
            // The phone changed hands: the previous person keeps nothing of it, unless they took it back just now.
            as(previous, () -> db.jdbc().sql("""
                    delete from device d where d.endpoint_sha256 = ? and not exists (
                      select 1 from device_endpoint_owner o where o.endpoint_sha256 = d.endpoint_sha256 and o.account_id = d.account_id)""")
                    .param(hash).update());
        }
    }

    @Override
    public void remove(UUID id) {
        UUID account = CurrentContext.accountId().orElseThrow(Forbidden::new);
        db.tx().withoutGroup(() -> {
            delete(account, id);
            return null;
        });
    }

    /** Inside a transaction of that account. */
    private void delete(UUID account, UUID id) {
        db.jdbc().sql("delete from device_endpoint_owner where account_id = ? and device_id = ?").params(account, id).update();
        db.jdbc().sql("delete from device where id = ?").param(id).update();
    }

    /** The phones an account receives push on now; those another account took over do not count. */
    List<Device> of(UUID account) {
        return as(account, () -> db.jdbc().sql("""
                select d.id, d.endpoint, d.p256dh, d.auth from device d
                join device_endpoint_owner o on o.endpoint_sha256 = d.endpoint_sha256 and o.account_id = d.account_id and o.device_id = d.id
                order by d.id""")
                .query((rs, n) -> new Device(rs.getObject(1, UUID.class),
                        new PushChannel.Subscription(rs.getString(2), rs.getString(3), rs.getString(4)))).list());
    }

    /** The push service no longer knows that subscription. Not if the browser renewed it in the meantime. */
    void forget(UUID account, Device device) {
        as(account, () -> {
            boolean same = db.jdbc().sql("select exists (select 1 from device where id = ? and endpoint_sha256 = ?)")
                    .params(device.id(), sha256(device.subscription().endpoint())).query(Boolean.class).single();
            if (same) {
                delete(account, device.id());
            }
            return null;
        });
    }

    /** Phones not registered since then: the app does it each time it opens. */
    int purge(java.time.Instant before) {
        record Old(UUID account, UUID device) {
        }
        Timestamp limit = Timestamp.from(before);
        List<Old> old = db.tx().withoutGroupNew(() -> db.jdbc()
                .sql("select account_id, device_id from device_endpoint_owner where taken_at < ? order by taken_at limit 1000").param(limit)
                .query((rs, n) -> new Old(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class))).list());
        int n = 0;
        for (Old o : old) {
            n += as(o.account(), () -> {
                // Again: it may have been registered in the meantime.
                db.jdbc().sql("delete from device_endpoint_owner where account_id = ? and device_id = ? and taken_at < ?")
                        .params(o.account(), o.device(), limit).update();
                return db.jdbc().sql("delete from device where id = ? and registered_at < ?").params(o.device(), limit).update();
            });
        }
        return n;
    }

    private <T> T as(UUID account, java.util.function.Supplier<T> action) {
        return CurrentContext.with(Context.ofAccount(account, null), () -> db.tx().withoutGroupNew(action));
    }

    // --- The person closed every session: probably a lost phone ---

    @Override
    public String name() {
        return "activities.devices";
    }

    @Override
    public Set<String> types() {
        return Set.of("access.sessions-closed.v1");
    }

    @Override
    public ModuleDb module() {
        return db;
    }

    @Override
    public void process(AccountEventReceived event) {
        // Only those from before: the event may arrive after the person signed in again on their phone.
        db.jdbc().sql("select id from device where registered_at <= ?").param(Timestamp.from(event.hour()))
                .query(UUID.class).list().forEach(id -> delete(event.accountId(), id));
    }

    static byte[] sha256(String text) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
