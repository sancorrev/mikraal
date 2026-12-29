package app.mikraal.keycloak;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.keycloak.models.SingleUseObjectProvider;

class EmailLimitTest {

    static final String NORA = "nora@example.com";

    long now;
    final Map<String, Long> kept = new HashMap<>();
    /** Keycloak's memory of things that happen once, with a clock that the test moves. */
    final SingleUseObjectProvider memory = (SingleUseObjectProvider) Proxy.newProxyInstance(EmailLimitTest.class.getClassLoader(),
            new Class<?>[] {SingleUseObjectProvider.class}, (proxy, method, args) -> {
                assertThat(method.getName()).isEqualTo("putIfAbsent");
                if (kept.getOrDefault((String) args[0], -1L) > now) {
                    return false;
                }
                kept.put((String) args[0], now + (Long) args[1]);
                return true;
            });
    final EmailLimit limit = new EmailLimit(40, 5);

    boolean ask(String kind, String address) {
        return limit.allows(memory, "realm", kind, address);
    }

    @Test
    void one_per_pause() {
        assertThat(ask("verify", NORA)).isTrue();
        now += 39;
        assertThat(ask("verify", NORA)).isFalse();
        now += 1;
        assertThat(ask("verify", NORA)).isTrue();
    }

    @Test
    void five_per_hour_and_then_again() {
        for (int i = 0; i < 5; i++) {
            assertThat(ask("verify", NORA)).isTrue();
            now += 60;
        }
        assertThat(ask("verify", NORA)).isFalse();
        now += 3600;
        assertThat(ask("verify", NORA)).isTrue();
    }

    @Test
    void by_address_whatever_its_case_and_by_kind() {
        assertThat(ask("verify", NORA)).isTrue();
        assertThat(ask("verify", "Nora@Example.com")).isFalse();
        assertThat(ask("recover", NORA)).isTrue();
        assertThat(ask("verify", "otra@example.com")).isTrue();
    }

    @Test
    void the_address_is_not_kept() {
        ask("verify", NORA);
        assertThat(kept.keySet()).isNotEmpty().noneMatch(k -> k.contains("nora") || k.contains("@"));
    }
}
