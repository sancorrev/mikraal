package app.mikraal.platform.language;

import java.io.IOException;
import java.io.InputStreamReader;
import java.io.Reader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.text.MessageFormat;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

/**
 * Texts the server writes (emails, notifications), in {@code texts/<catalog>.<language>.properties}
 * in UTF-8. Fallback rule: Valencian, Catalan, Spanish; any other, Spanish. If a translation is missing,
 * Spanish is used: nothing is invented. Spanish is the reference and has every key.
 */
public class TextCatalog {

    private static final Pattern NAME = Pattern.compile("([a-z0-9-]+)\\.([A-Za-z-]+)\\.properties");
    private final Map<String, Properties> loaded = new ConcurrentHashMap<>();

    public String text(String catalog, String key, Language language, Object... arguments) {
        if (spanish(catalog).getProperty(key) == null) {
            throw new MissingText(catalog, key);
        }
        for (Language i : language.chain()) {
            String t = properties(catalog, i).getProperty(key);
            if (t != null) {
                return arguments.length == 0 ? t : new MessageFormat(t, i.locale()).format(arguments);
            }
        }
        throw new MissingText(catalog, key);
    }

    /** Names of the catalogs on the classpath. */
    public Set<String> catalogs() {
        Set<String> r = new TreeSet<>();
        for (Resource f : resources("classpath*:texts/*.properties")) {
            Matcher m = NAME.matcher(f.getFilename() == null ? "" : f.getFilename());
            if (m.matches()) {
                r.add(m.group(1));
            }
        }
        return r;
    }

    /** Keys of other languages that do not exist in Spanish ("language:key"). Must be empty. */
    public Set<String> keysWithoutSpanish(String catalog) {
        Set<String> r = new TreeSet<>();
        Properties es = spanish(catalog);
        for (Language i : Language.values()) {
            if (i != Language.ES_ES) {
                properties(catalog, i).stringPropertyNames().stream()
                        .filter(k -> es.getProperty(k) == null)
                        .forEach(k -> r.add(i.label() + ":" + k));
            }
        }
        return r;
    }

    private Properties spanish(String catalog) {
        return properties(catalog, Language.ES_ES);
    }

    private Properties properties(String catalog, Language language) {
        return loaded.computeIfAbsent(catalog + "." + language.label(), k -> {
            Properties p = new Properties();
            for (Resource f : resources("classpath*:texts/" + k + ".properties")) {
                try (Reader r = new InputStreamReader(f.getInputStream(), StandardCharsets.UTF_8)) {
                    p.load(r);
                } catch (IOException e) {
                    throw new UncheckedIOException(e);
                }
            }
            return p;
        });
    }

    private static Resource[] resources(String pattern) {
        try {
            return new PathMatchingResourcePatternResolver().getResources(pattern);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
