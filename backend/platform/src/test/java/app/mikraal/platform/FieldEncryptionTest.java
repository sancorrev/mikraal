package app.mikraal.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.encryption.LocalKeyStore;
import app.mikraal.platform.encryption.FieldEncryption;
import app.mikraal.platform.encryption.FieldEncryption.Location;
import app.mikraal.platform.encryption.KeyDestroyed;
import app.mikraal.platform.encryption.UnreadableData;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.NoActiveGroup;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.testing.TestDatabase;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

class FieldEncryptionTest {

    static PlatformEnvironment environment;
    static FieldEncryption encryption;
    static final UUID BREZO = Ids.newId();
    static final UUID DRAGO = Ids.newId();
    static final String MASTER = Base64.getEncoder().encodeToString(new byte[32]);

    @BeforeAll
    static void prepare() {
        environment = new PlatformEnvironment(TestDatabase.newDatabase(), 3);
        encryption = new FieldEncryption(environment.platform, new LocalKeyStore(MASTER), environment.clock);
    }

    @AfterAll
    static void close() {
        environment.close();
    }

    static <T> T in(UUID group, Supplier<T> f) {
        return CurrentContext.with(Context.system(group), f);
    }

    @Test
    void encrypts_and_decrypts_and_the_plaintext_never_appears() {
        UUID round = Ids.newId();
        Location u = new Location("health_record", "alergias", Ids.newId());
        byte[] c = in(BREZO, () -> encryption.encrypt(round, "Synthetic pollen allergy", u));
        assertThat(new String(c, StandardCharsets.ISO_8859_1)).doesNotContain("polen");
        assertThat(FieldEncryption.roundOf(c)).isEqualTo(round);
        assertThat(in(BREZO, () -> encryption.decrypt(c, u))).isEqualTo("Synthetic pollen allergy");
    }

    @Test
    void after_destroying_a_round_key_its_fields_are_unreadable_and_another_rounds_are_not() {
        UUID round2526 = Ids.newId();
        UUID round2627 = Ids.newId();
        Location u1 = new Location("health_record", "medicacion", Ids.newId());
        Location u2 = new Location("health_record", "medicacion", Ids.newId());
        byte[] old = in(BREZO, () -> encryption.encrypt(round2526, "old round data", u1));
        byte[] current = in(BREZO, () -> encryption.encrypt(round2627, "current round data", u2));

        in(BREZO, () -> {
            encryption.destroyKey(round2526);
            return null;
        });

        assertThatThrownBy(() -> in(BREZO, () -> encryption.decrypt(old, u1))).isInstanceOf(UnreadableData.class);
        assertThat(in(BREZO, () -> encryption.decrypt(current, u2))).isEqualTo("current round data");
        // And it cannot encrypt again with the destroyed key.
        assertThatThrownBy(() -> in(BREZO, () -> encryption.encrypt(round2526, "x", u1))).isInstanceOf(KeyDestroyed.class);
        // The key was not deleted: when it was destroyed is recorded.
        long destroyed = in(BREZO, () -> environment.platform.tx().inGroup(() -> environment.platform.jdbc()
                .sql("select count(*) from data_keys where round_id = ? and wrapped_key is null and destroyed_at is not null")
                .param(round2526).query(Long.class).single()));
        assertThat(destroyed).isEqualTo(1);
    }

    @Test
    void a_value_copied_to_another_row_column_or_group_does_not_decrypt() {
        UUID round = Ids.newId();
        Location u = new Location("health_record", "alergias", Ids.newId());
        byte[] c = in(BREZO, () -> encryption.encrypt(round, "secret", u));
        assertThatThrownBy(() -> in(BREZO, () -> encryption.decrypt(c, new Location("health_record", "alergias", Ids.newId()))))
                .isInstanceOf(UnreadableData.class);
        assertThatThrownBy(() -> in(BREZO, () -> encryption.decrypt(c, new Location("health_record", "other", u.rowId()))))
                .isInstanceOf(UnreadableData.class);
        assertThatThrownBy(() -> in(DRAGO, () -> encryption.decrypt(c, u))).isInstanceOf(UnreadableData.class);
    }

    @Test
    void each_group_has_its_own_key_for_the_same_round() {
        UUID round = Ids.newId();
        Location u = new Location("t", "c", Ids.newId());
        in(BREZO, () -> encryption.encrypt(round, "a", u));
        in(DRAGO, () -> encryption.encrypt(round, "b", u));
        in(BREZO, () -> {
            encryption.destroyKey(round);
            return null;
        });
        byte[] ofDrago = in(DRAGO, () -> encryption.encrypt(round, "still", u));
        assertThat(in(DRAGO, () -> encryption.decrypt(ofDrago, u))).isEqualTo("still");
    }

    @Test
    void with_another_master_key_data_keys_cannot_be_read() {
        UUID round = Ids.newId();
        Location u = new Location("t", "c", Ids.newId());
        byte[] c = in(BREZO, () -> encryption.encrypt(round, "x", u));
        byte[] other = new byte[32];
        other[0] = 1;
        var withAnother = new FieldEncryption(environment.platform,
                new LocalKeyStore(Base64.getEncoder().encodeToString(other)), environment.clock);
        assertThatThrownBy(() -> in(BREZO, () -> withAnother.decrypt(c, u))).isInstanceOf(UnreadableData.class);
    }

    @Test
    void without_group_nothing_is_encrypted_or_decrypted() {
        assertThatThrownBy(() -> encryption.encrypt(Ids.newId(), "x", new Location("t", "c", Ids.newId())))
                .isInstanceOf(NoActiveGroup.class);
    }
}
