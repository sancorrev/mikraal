package app.mikraal.platform.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.encryption.LocalKeyStore;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class PlatformConfigurationTest {

    static final String KEY = "bWlrcmFhbC1zb2xvLWRlc2Fycm9sbG8tbm8tdmFsZS0=";

    @Test
    void outside_local_and_test_the_local_master_key_is_rejected() {
        MockEnvironment env = new MockEnvironment().withProperty("mikraal.encryption.local-master-key", KEY);
        env.setActiveProfiles("production");
        assertThatThrownBy(() -> new PlatformConfiguration().keyStore(env))
                .hasMessageContaining("KMS");
    }

    @Test
    void without_a_key_it_does_not_start_even_locally() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("local");
        assertThatThrownBy(() -> new PlatformConfiguration().keyStore(env)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void locally_the_development_key_is_used() {
        MockEnvironment env = new MockEnvironment().withProperty("mikraal.encryption.local-master-key", KEY);
        env.setActiveProfiles("local");
        assertThat(new PlatformConfiguration().keyStore(env)).isInstanceOf(LocalKeyStore.class);
    }
}
