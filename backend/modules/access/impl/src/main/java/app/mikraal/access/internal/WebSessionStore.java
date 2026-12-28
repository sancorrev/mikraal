package app.mikraal.access.internal;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.encryption.OpaqueSecret;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

/** {@code access.web_session}: the tokens go in and out encrypted with the session's own identifier. */
class WebSessionStore {

    private static final String ACCESS = "access.web_session.access_token";
    private static final String REFRESH = "access.web_session.refresh_token";

    /**
     * @param renewableUntil when the provider stops renewing it
     * @param expiresAt      its end if it is not used again
     * @param endsAt         its end whatever happens
     */
    record Times(Instant accessExpiresAt, Instant renewableUntil, Instant expiresAt, Instant endsAt) {
    }

    /** @param sid the provider's session, which several webs of the same browser can share */
    record Expired(byte[] idHash, String sid) {
    }

    /** A stored session. The tokens are only opened when asked for. */
    record Stored(OpaqueSecret id, OidcClient.Identity identity, Times times, long renewals, boolean closed,
                  byte[] sealedAccess, byte[] sealedRefresh) {

        String accessToken() {
            return id.open(sealedAccess, ACCESS);
        }

        String refreshToken() {
            return id.open(sealedRefresh, REFRESH);
        }
    }

    private final ModuleDb db;

    WebSessionStore(ModuleDb db) {
        this.db = db;
    }

    void insert(OpaqueSecret id, String web, OidcClient.Identity who, OidcClient.Tokens tokens, Times times, Instant now) {
        db.tx().withoutGroup(() -> db.jdbc().sql("""
                insert into web_session (id_hash, web, idp_subject, sid, access_token, refresh_token, access_expires_at,
                                         renewable_until, expires_at, ends_at, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
                .params(id.hash(), web, who.subject(), who.sid(), id.seal(tokens.access(), ACCESS), id.seal(tokens.refresh(), REFRESH),
                        at(times.accessExpiresAt()), at(times.renewableUntil()), at(times.expiresAt()), at(times.endsAt()),
                        at(now)).update());
    }

    Optional<Stored> find(OpaqueSecret id, String web) {
        return db.tx().withoutGroup(() -> db.jdbc().sql("""
                select idp_subject, sid, access_token, refresh_token, access_expires_at, renewable_until, expires_at, ends_at,
                       renewals, closed_at is not null as closed
                from web_session where id_hash = ? and web = ?""")
                .params(id.hash(), web)
                .query((rs, n) -> new Stored(id, new OidcClient.Identity(rs.getString("idp_subject"), rs.getString("sid")),
                        new Times(rs.getTimestamp("access_expires_at").toInstant(), rs.getTimestamp("renewable_until").toInstant(),
                                rs.getTimestamp("expires_at").toInstant(), rs.getTimestamp("ends_at").toInstant()),
                        rs.getLong("renewals"), rs.getBoolean("closed"), rs.getBytes("access_token"), rs.getBytes("refresh_token")))
                .optional());
    }

    /** It is being used: it now expires then. Never brings it forward nor revives one that is over. */
    void used(Stored s, Instant expiresAt, Instant now) {
        db.tx().withoutGroup(() -> db.jdbc().sql("""
                update web_session set expires_at = ? where id_hash = ? and expires_at < ? and expires_at > ? and closed_at is null""")
                .params(at(expiresAt), s.id().hash(), at(expiresAt), at(now)).update());
    }

    /** Reserves the renewal of these very tokens until then. False if another request has it or already did it. */
    boolean reserveRenewal(Stored s, Instant now, Instant until) {
        return db.tx().withoutGroup(() -> db.jdbc().sql("""
                update web_session set renewing_until = ?
                where id_hash = ? and renewals = ? and closed_at is null and (renewing_until is null or renewing_until <= ?)""")
                .params(at(until), s.id().hash(), s.renewals(), at(now)).update()) == 1;
    }

    void releaseRenewal(Stored s) {
        db.tx().withoutGroup(() -> db.jdbc().sql("update web_session set renewing_until = null where id_hash = ? and renewals = ?")
                .params(s.id().hash(), s.renewals()).update());
    }

    /** False if the session was closed meanwhile: the new tokens are kept nowhere. */
    boolean renewed(Stored s, OidcClient.Tokens tokens, Times times) {
        return db.tx().withoutGroup(() -> db.jdbc().sql("""
                update web_session set access_token = ?, refresh_token = ?, access_expires_at = ?,
                       renewable_until = ?, expires_at = greatest(expires_at, ?),
                       renewals = renewals + 1, renewing_until = null
                where id_hash = ? and renewals = ? and closed_at is null""")
                .params(s.id().seal(tokens.access(), ACCESS), s.id().seal(tokens.refresh(), REFRESH), at(times.accessExpiresAt()),
                        at(times.renewableUntil()), at(times.expiresAt()), s.id().hash(), s.renewals()).update()) == 1;
    }

    void markClosed(OpaqueSecret id, Instant now) {
        db.tx().withoutGroup(() -> db.jdbc().sql("update web_session set closed_at = coalesce(closed_at, ?) where id_hash = ?")
                .params(at(now), id.hash()).update());
    }

    void delete(OpaqueSecret id, String web) {
        db.tx().withoutGroup(() -> db.jdbc().sql("delete from web_session where id_hash = ? and web = ?")
                .params(id.hash(), web).update());
    }

    /** Every browser of the person, on any web. Joins the caller's transaction. */
    void deleteAllOf(String idpSubject) {
        db.tx().withoutGroup(() -> db.jdbc().sql("delete from web_session where idp_subject = ?").param(idpSubject).update());
    }

    /** Every web of one session of the provider. */
    void deleteAllWith(String sid) {
        db.tx().withoutGroup(() -> db.jdbc().sql("delete from web_session where sid = ?").param(sid).update());
    }

    List<Expired> expired(Instant now) {
        return db.tx().withoutGroup(() -> db.jdbc().sql("select id_hash, sid from web_session where expires_at <= ?").param(at(now))
                .query((rs, n) -> new Expired(rs.getBytes(1), rs.getString(2))).list());
    }

    /** Whether some web still has that session of the provider open. */
    boolean inUse(String sid, Instant now) {
        return db.tx().withoutGroup(() -> db.jdbc().sql("""
                select exists (select 1 from web_session where sid = ? and expires_at > ? and closed_at is null)""")
                .params(sid, at(now)).query(Boolean.class).single());
    }

    int delete(Expired e) {
        return db.tx().withoutGroup(() -> db.jdbc().sql("delete from web_session where id_hash = ?").param(e.idHash()).update());
    }

    private static Timestamp at(Instant i) {
        return Timestamp.from(i);
    }
}
