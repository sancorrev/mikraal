package app.mikraal.access.internal;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.encryption.OpaqueSecret;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;

/** {@code access.sign_in_attempt}: what has to match when the person comes back from the provider. */
class SignInAttempts {

    private static final String NONCE = "access.sign_in_attempt.nonce";
    private static final String VERIFIER = "access.sign_in_attempt.verifier";

    record OneTime(String nonce, String verifier) {
    }

    private final ModuleDb db;

    SignInAttempts(ModuleDb db) {
        this.db = db;
    }

    void insert(OpaqueSecret id, String web, OpaqueSecret state, OneTime values, Instant expiresAt) {
        db.tx().withoutGroup(() -> db.jdbc().sql("""
                insert into sign_in_attempt (id_hash, web, state_hash, nonce, verifier, expires_at) values (?, ?, ?, ?, ?, ?)""")
                .params(id.hash(), web, state.hash(), id.seal(values.nonce(), NONCE), id.seal(values.verifier(), VERIFIER),
                        Timestamp.from(expiresAt)).update());
    }

    /** Takes the attempt: a second time it no longer exists. With another state it is left as it was. */
    Optional<OneTime> take(OpaqueSecret id, String web, OpaqueSecret state, Instant now) {
        return db.tx().withoutGroup(() -> db.jdbc().sql("""
                delete from sign_in_attempt where id_hash = ? and web = ? and state_hash = ? and expires_at > ?
                returning nonce, verifier""")
                .params(id.hash(), web, state.hash(), Timestamp.from(now))
                .query((rs, n) -> new OneTime(id.open(rs.getBytes(1), NONCE), id.open(rs.getBytes(2), VERIFIER))).optional());
    }

    int deleteExpired(Instant now) {
        return db.tx().withoutGroup(() -> db.jdbc().sql("delete from sign_in_attempt where expires_at <= ?")
                .param(Timestamp.from(now)).update());
    }
}
