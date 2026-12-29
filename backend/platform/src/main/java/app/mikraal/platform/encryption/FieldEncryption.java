package app.mikraal.platform.encryption;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.CurrentContext;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.Optional;
import java.util.UUID;

/**
 * Envelope field encryption. Each group and round has its data key, stored wrapped by the master
 * key ({@link KeyStore}) in {@code platform.data_keys}.
 *
 * <p>Field format: {@code 0x01 | round (16 bytes) | IV (12) | ciphertext and tag}. The additional
 * authenticated data includes group, table, column and row: a value copied to another row does not decrypt.
 *
 * <p>Destroying a round's key makes all its fields unreadable and does not affect other rounds.
 */
public class FieldEncryption {

    private static final byte VERSION = 1;

    private final ModuleDb platform;
    private final KeyStore store;
    private final Clock clock;

    public FieldEncryption(ModuleDb platform, KeyStore store, Clock clock) {
        this.platform = platform;
        this.store = store;
        this.clock = clock;
    }

    /** Where the field lives. Authenticated together with the data. */
    public record Location(String table, String column, UUID rowId) {
    }

    public byte[] encrypt(UUID roundId, String plaintext, Location where) {
        return encryptBytes(roundId, plaintext.getBytes(StandardCharsets.UTF_8), where);
    }

    public String decrypt(byte[] encryption, Location where) {
        return new String(decryptBytes(encryption, where), StandardCharsets.UTF_8);
    }

    /** Same format as a text field, for binary content (an uploaded file). */
    public byte[] encryptBytes(UUID roundId, byte[] plaintext, Location where) {
        UUID tenant = CurrentContext.tenantRequired();
        byte[] key = dataKey(tenant, roundId, true).orElseThrow(KeyDestroyed::new);
        byte[] ct = Aes.encrypt(key, plaintext, aad(tenant, roundId, where));
        return ByteBuffer.allocate(1 + 16 + ct.length).put(VERSION)
                .putLong(roundId.getMostSignificantBits()).putLong(roundId.getLeastSignificantBits())
                .put(ct).array();
    }

    public byte[] decryptBytes(byte[] encryption, Location where) {
        UUID tenant = CurrentContext.tenantRequired();
        if (encryption == null || encryption.length < 17 || encryption[0] != VERSION) {
            throw new UnreadableData();
        }
        ByteBuffer b = ByteBuffer.wrap(encryption);
        b.get();
        UUID roundId = new UUID(b.getLong(), b.getLong());
        byte[] ct = new byte[b.remaining()];
        b.get(ct);
        byte[] key = dataKey(tenant, roundId, false).orElseThrow(UnreadableData::new);
        try {
            return Aes.decrypt(key, ct, aad(tenant, roundId, where));
        } catch (GeneralSecurityException e) {
            throw new UnreadableData();
        }
    }

    /** Round of the encrypted field, without decrypting it. */
    public static UUID roundOf(byte[] encryption) {
        ByteBuffer b = ByteBuffer.wrap(encryption);
        b.get();
        return new UUID(b.getLong(), b.getLong());
    }

    /** Whether the field can still be decrypted, without doing it: false once its round's key is destroyed. */
    public boolean readable(byte[] encryption) {
        return dataKey(CurrentContext.tenantRequired(), roundOf(encryption), false).isPresent();
    }

    /** Destroys the round's data key in the active group. Irreversible. */
    public void destroyKey(UUID roundId) {
        UUID tenant = CurrentContext.tenantRequired();
        platform.tx().inGroupNew(() -> platform.jdbc()
                .sql("""
                     insert into data_keys (tenant_id, round_id, wrapped_key, created_at, destroyed_at)
                     values (?, ?, null, ?, ?)
                     on conflict (tenant_id, round_id) do update
                       set wrapped_key = null, destroyed_at = coalesce(data_keys.destroyed_at, excluded.destroyed_at)""")
                .params(tenant, roundId, now(), now())
                .update());
    }

    private Optional<byte[]> dataKey(UUID tenant, UUID roundId, boolean createIfMissing) {
        String context = "group=" + tenant + "|round=" + roundId;
        return platform.tx().inGroupNew(() -> {
            Optional<Optional<byte[]>> row = readKey(roundId);
            if (row.isEmpty() && createIfMissing) {
                byte[] newOne = Aes.newKey();
                platform.jdbc()
                        .sql("insert into data_keys (tenant_id, round_id, wrapped_key, created_at) values (?, ?, ?, ?) "
                             + "on conflict do nothing")
                        .params(tenant, roundId, store.wrap(newOne, context), now())
                        .update();
                row = readKey(roundId);
            }
            return row.flatMap(e -> e).map(wrapped -> store.unwrap(wrapped, context));
        });
    }

    /** Empty if it does not exist; {@code Optional.of(Optional.empty())} if destroyed. */
    private Optional<Optional<byte[]>> readKey(UUID roundId) {
        return platform.jdbc().sql("select wrapped_key from data_keys where round_id = ?")
                .param(roundId)
                .query((rs, n) -> Optional.ofNullable(rs.getBytes(1)))
                .optional();
    }

    private Timestamp now() {
        return Timestamp.from(clock.instant());
    }

    private static String aad(UUID tenant, UUID roundId, Location where) {
        return "mikraal/v1|" + tenant + "|" + roundId + "|" + where.table() + "|" + where.column() + "|" + where.rowId();
    }
}
