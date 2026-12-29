package app.mikraal.keycloak;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** That the theme takes its looks from the design, says everything in Spanish and is made for the Keycloak there is. */
class ThemeTest {

    static final Path ROOT = Path.of(System.getProperty("mikraal.root"));
    static final Path SOURCE = ROOT.resolve("infra/local/keycloak/extension/src/main/resources/theme/mikraal");
    /** Of what this realm does not have: other providers, passkeys, wallets, consents. */
    static final Pattern NOT_HERE = Pattern.compile("(webauthn|oid4vp|identity-?[pP]rovider|clientDelegation|orLabel|signInWithProvider|error-non-ascii).*");

    static String packaged(String path) {
        try (InputStream in = ThemeTest.class.getClassLoader().getResourceAsStream("theme/mikraal/" + path)) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    static Properties properties(InputStream in) throws IOException {
        Properties p = new Properties();
        try (in) {
            p.load(new InputStreamReader(in, StandardCharsets.UTF_8));
        }
        return p;
    }

    static Map<String, String> templates(String type) throws IOException {
        try (Stream<Path> files = Files.walk(SOURCE.resolve(type))) {
            return files.filter(f -> f.toString().endsWith(".ftl")).collect(Collectors.toMap(f -> f.getFileName().toString(), f -> {
                try {
                    return Files.readString(f);
                } catch (IOException e) {
                    throw new UncheckedIOException(e);
                }
            }, String::concat));
        }
    }

    static Set<String> found(Pattern p, String in) {
        return p.matcher(in).results().map((MatchResult m) -> m.group(1)).collect(Collectors.toCollection(TreeSet::new));
    }

    @Test
    void it_is_made_and_tested_for_the_keycloak_that_runs() throws IOException {
        String version = System.getProperty("mikraal.keycloak");
        for (String file : List.of("infra/local/compose.yml", "backend/app/src/test/java/app/mikraal/app/testing/LocalKeycloak.java")) {
            assertThat(found(Pattern.compile("keycloak/keycloak:([\\w.-]+)"), Files.readString(ROOT.resolve(file)))).as(file).containsExactly(version);
        }
    }

    @Test
    void every_class_of_the_templates_is_in_the_css_generated_from_the_app() throws IOException {
        String css = packaged("login/resources/css/mikraal.css");
        Set<String> used = new TreeSet<>();
        for (String t : templates("login").values()) {
            String noConditions = t.replaceAll("<#if [^>]*>|</#if>|<#[^>]*>", " ");
            for (String c : found(Pattern.compile("class=\"([^\"]*)\""), noConditions)) {
                Stream.of(c.replaceAll("\\$\\{[^}]*}", " ").trim().split("\\s+")).filter(x -> !x.isBlank() && !x.endsWith("-")).forEach(used::add);
            }
        }
        assertThat(used).contains("ui-button", "ui-field", "screen-footer", "account-heroTitle");
        assertThat(used).allSatisfy(c -> assertThat(css).contains("." + c));
        for (String kind : List.of("primary", "quiet")) {
            assertThat(css).contains(".ui-" + kind);
        }
    }

    @Test
    void no_colour_nor_font_is_written_by_hand() throws IOException {
        Pattern colour = Pattern.compile("(#[0-9a-fA-F]{6}\\b|#[0-9a-fA-F]{3}\\b|rgba?\\()");
        for (String type : List.of("login", "email")) {
            templates(type).forEach((name, t) -> assertThat(found(colour, t)).as(name).isEmpty());
        }
        assertThat(found(colour, Files.readString(SOURCE.resolve("login/resources/css/pages.css")))).isEmpty();
    }

    @Test
    void nothing_comes_from_another_site_and_no_script_or_style_is_written_in_the_page() throws IOException {
        String all = String.join("\n", templates("login").values());
        assertThat(all).doesNotContain("http://").doesNotContain("https://").doesNotContain(" style=").doesNotContain("javascript:");
        assertThat(found(Pattern.compile("\\s(on[a-z]+)="), all)).isEmpty();
        assertThat(found(Pattern.compile("(<script(?![^>]*\\ssrc=)[^>]*>)"), all)).isEmpty();
        assertThat(found(Pattern.compile("url\\(\"?([^)\"]+)"), packaged("login/resources/css/mikraal.css"))).allMatch(u -> u.startsWith("../fonts/"));
        assertThat(String.join("\n", templates("email").values())).doesNotContain("<img").doesNotContain("http://").doesNotContain("https://");
    }

    /** Keycloak ends in English what a language does not have: that place is taken by Spanish. */
    @ParameterizedTest
    @ValueSource(strings = {"login", "email"})
    void whatever_is_not_translated_is_in_spanish(String type) throws IOException {
        Properties last = properties(ThemeTest.class.getClassLoader().getResourceAsStream("theme/mikraal/" + type + "/messages/messages_en.properties"));
        Path stock = Path.of(System.getProperty("mikraal.stock"), "theme/base", type, "messages");
        Properties english = properties(Files.newInputStream(stock.resolve("messages_en.properties")));
        Set<String> onlyEnglish = new TreeSet<>(english.stringPropertyNames());
        onlyEnglish.removeAll(last.stringPropertyNames());
        onlyEnglish.removeIf(k -> NOT_HERE.matcher(k).matches());
        assertThat(onlyEnglish).allMatch(k -> type.equals("email") && k.startsWith("accountNotification"));

        Set<String> used = found(Pattern.compile("msg\\(\"([^\"]+)\""), String.join("\n", templates(type).values()));
        assertThat(used).isNotEmpty().allSatisfy(k -> assertThat(last.getProperty(k)).as(k).isNotBlank());
    }

    @Test
    void only_the_families_text_speaks_of_children() throws IOException {
        Properties ours = properties(Files.newInputStream(SOURCE.resolve("login/messages/messages_es.properties")));
        ours.putAll(properties(Files.newInputStream(SOURCE.resolve("email/messages/messages_es.properties"))));
        assertThat(ours.stringPropertyNames().stream().filter(k -> ours.getProperty(k).toLowerCase().matches(".*(hij[oa]|famili).*")))
                .containsExactly("signUpForFamilies");
    }
}
