package app.mikraal.platform.files;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.platform.id.Ids;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Short-lived signed links to open a file (package 05). */
class FileLinksTest {

    static final byte[] KEY = "made-up-link-key-for-tests-0123456789".getBytes();

    @Test
    void a_link_opens_until_it_expires_and_never_after() {
        Instant t0 = Instant.parse("2026-12-20T10:00:00Z");
        FileLinks links = new FileLinks(KEY, Clock.fixed(t0, ZoneOffset.UTC));
        UUID file = Ids.newId();
        UUID group = Ids.newId();
        UUID account = Ids.newId();
        String token = links.token(links.issue(file, group, account, Duration.ofMinutes(5)));
        assertThat(links.verify(token)).hasValueSatisfying(c -> {
            assertThat(c.fileId()).isEqualTo(file);
            assertThat(c.tenantId()).isEqualTo(group);
            assertThat(c.accountId()).isEqualTo(account);
        });
        FileLinks later = new FileLinks(KEY, Clock.fixed(t0.plus(Duration.ofMinutes(5)), ZoneOffset.UTC));
        assertThat(later.verify(token)).isEmpty();
        // Validity is capped at the maximum.
        assertThat(links.issue(file, group, account, Duration.ofHours(2)).expiresAt()).isEqualTo(t0.plus(FileStore.MAX_VALIDITY));
    }

    @Test
    void an_altered_link_or_one_signed_with_another_key_does_not_open() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-20T10:00:00Z"), ZoneOffset.UTC);
        FileLinks links = new FileLinks(KEY, clock);
        String token = links.token(links.issue(Ids.newId(), Ids.newId(), Ids.newId(), Duration.ofMinutes(5)));
        char last = token.charAt(10);
        String altered = token.substring(0, 10) + (last == 'A' ? 'B' : 'A') + token.substring(11);
        assertThat(links.verify(altered)).isEmpty();
        assertThat(new FileLinks("another-made-up-key-for-tests-987654321".getBytes(), clock).verify(token)).isEmpty();
        assertThat(links.verify("nonsense")).isEmpty();
        assertThat(links.verify(null)).isEmpty();
    }
}
