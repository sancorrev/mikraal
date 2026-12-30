package app.mikraal.activities.internal;

import static org.assertj.core.api.Assertions.assertThat;

import app.mikraal.platform.language.Language;
import app.mikraal.platform.language.TextCatalog;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.EnumMap;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.Test;

class TemplateTest {

    private final TextCatalog texts = new TextCatalog();

    @Test
    void every_kind_has_its_four_texts_and_the_catalog_has_no_others() throws Exception {
        Set<String> expected = new TreeSet<>();
        for (Template t : Template.values()) {
            // Only the channels it leaves by: the coordination's have no push.
            Set.of("push.title", "push.body", "email.subject", "email.body").stream()
                    .filter(k -> t.channels().contains(k.substring(0, k.indexOf('.')))).forEach(k -> expected.add(t.kind() + "." + k));
            assertThat(Template.of(t.kind())).isEqualTo(t);
        }
        Properties p = new Properties();
        try (var in = getClass().getResourceAsStream("/texts/notifications.es-ES.properties")) {
            p.load(new java.io.InputStreamReader(in, StandardCharsets.UTF_8));
        }
        assertThat(new TreeSet<>(p.stringPropertyNames())).isEqualTo(expected);
    }

    @Test
    void nothing_is_left_to_fill_in_in_any_kind_or_language() {
        Map<Template.Field, String> values = new EnumMap<>(Template.Field.class);
        // A name with braces or quotes, which MessageFormat would misread.
        for (Template.Field f : Template.Field.values()) {
            values.put(f, "Tropa d'Aigua " + f.ordinal());
        }
        for (Template t : Template.values()) {
            for (Language l : Language.values()) {
                for (Template.Text x : t.channels().stream()
                        .map(c -> "push".equals(c) ? t.push(texts, l, values) : t.email(texts, l, values)).toList()) {
                    assertThat(x.title() + x.body()).doesNotContain("{").doesNotContain("}");
                    assertThat(x.title()).isNotBlank().contains("d'Aigua");
                }
            }
        }
    }

    @Test
    void only_a_scouters_notice_and_a_change_of_account_leave_at_any_hour_and_on_their_own() {
        for (Template t : Template.values()) {
            assertThat(t.automatic()).as(t.kind()).isEqualTo(t != Template.NOTICE && t != Template.GROUP_ACCOUNT_CHANGED);
            assertThat(t.several().audience() == Template.Audience.COORDINATION).as(t.kind())
                    .isEqualTo(t.audience() == Template.Audience.COORDINATION);
        }
    }

    @Test
    void only_the_reminders_can_be_silenced() {
        for (Topic t : Topic.values()) {
            assertThat(t.canSilence()).as(t.name()).isEqualTo(t == Topic.REMINDERS);
        }
    }

    @Test
    void retries_wait_longer_each_time_up_to_an_hour() {
        assertThat(NotificationsJdbc.backoff(1)).isEqualTo(Duration.ofSeconds(10));
        assertThat(NotificationsJdbc.backoff(2)).isEqualTo(Duration.ofSeconds(40));
        assertThat(NotificationsJdbc.backoff(6)).isEqualTo(Duration.ofHours(1));
        assertThat(NotificationsJdbc.backoff(NotificationsJdbc.MAX_ATTEMPTS)).isEqualTo(Duration.ofHours(1));
    }
}
