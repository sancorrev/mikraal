package app.mikraal.platform.encryption;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;

class OpaqueSecretTest {

    @Test
    void each_one_is_different_and_long_enough_not_to_be_guessed() {
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 1000; i++) {
            String v = OpaqueSecret.random().value();
            assertThat(v).matches("[A-Za-z0-9_-]{43}");
            seen.add(v);
        }
        assertThat(seen).hasSize(1000);
    }

    @Test
    void only_the_same_secret_for_the_same_purpose_opens_what_it_sealed() {
        OpaqueSecret secret = OpaqueSecret.random();
        byte[] sealed = secret.seal("a token", "one");
        assertThat(new String(sealed, StandardCharsets.ISO_8859_1)).doesNotContain("a token");
        assertThat(OpaqueSecret.of(secret.value()).orElseThrow().open(sealed, "one")).isEqualTo("a token");
        assertThat(secret.seal("a token", "one")).isNotEqualTo(sealed);

        assertThatThrownBy(() -> OpaqueSecret.random().open(sealed, "one")).isInstanceOf(RuntimeException.class);
        assertThatThrownBy(() -> secret.open(sealed, "another")).isInstanceOf(RuntimeException.class);
        sealed[sealed.length - 1] ^= 1;
        assertThatThrownBy(() -> secret.open(sealed, "one")).isInstanceOf(RuntimeException.class);
    }

    @Test
    void neither_its_hash_nor_its_text_reveal_it() {
        OpaqueSecret secret = OpaqueSecret.random();
        assertThat(secret.hash()).hasSize(32).isEqualTo(OpaqueSecret.of(secret.value()).orElseThrow().hash());
        assertThat(new String(secret.hash(), StandardCharsets.ISO_8859_1)).doesNotContain(secret.value());
        assertThat(secret.toString()).doesNotContain(secret.value());
    }

    @Test
    void what_cannot_be_one_of_ours_is_not_looked_for() {
        for (String v : new String[] {null, "", "short", "a".repeat(42), "a".repeat(44), "a".repeat(42) + "=", "a".repeat(42) + "\n"}) {
            assertThat(OpaqueSecret.of(v)).isEmpty();
        }
    }
}
