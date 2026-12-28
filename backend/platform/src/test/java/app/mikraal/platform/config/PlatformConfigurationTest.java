package app.mikraal.platform.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.encryption.LocalKeyStore;
import app.mikraal.platform.push.PushEndpoints;
import app.mikraal.platform.push.WebPushChannel;
import java.time.Clock;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import tools.jackson.databind.json.JsonMapper;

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

    /** Package 11: with the VAPID keys of the installation there is Web Push; without them, only email. */
    @Test
    void web_push_needs_the_keys_of_the_installation() {
        PlatformConfiguration c = new PlatformConfiguration();
        MockEnvironment env = new MockEnvironment().withProperty("mikraal.push.allowed-hosts", "fcm.googleapis.com, *.notify.windows.com");
        PushEndpoints endpoints = c.pushEndpoints(env);
        assertThat(endpoints.allows("https://a.notify.windows.com/x")).isTrue();
        JsonMapper json = JsonMapper.builder().build();
        assertThat(c.webPushChannel(env, endpoints, json, Clock.systemUTC())).isNotInstanceOf(WebPushChannel.class);
        // The key pair of the example of RFC 8291.
        env.withProperty("mikraal.push.vapid.private-key", "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw")
                .withProperty("mikraal.push.vapid.subject", "mailto:push@example.com");
        assertThatThrownBy(() -> c.webPushChannel(env, endpoints, json, Clock.systemUTC())).isInstanceOf(IllegalStateException.class);
        env.withProperty("mikraal.push.vapid.public-key",
                "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
        assertThat(c.webPushChannel(env, endpoints, json, Clock.systemUTC())).isInstanceOf(WebPushChannel.class);
    }
}
