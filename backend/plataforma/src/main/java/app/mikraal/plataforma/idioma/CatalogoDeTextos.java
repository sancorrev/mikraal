package app.mikraal.plataforma.idioma;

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
 * Textos que redacta el servidor (correos, notificaciones), en {@code textos/<catalogo>.<idioma>.properties}
 * en UTF-8. Regla de caída: valenciano, catalán, castellano; cualquier otro, castellano. Si falta una
 * traducción se deja el castellano: no se inventa. El castellano es la referencia y tiene todas las claves.
 */
public class CatalogoDeTextos {

    private static final Pattern NOMBRE = Pattern.compile("([a-z0-9-]+)\\.([A-Za-z-]+)\\.properties");
    private final Map<String, Properties> cargados = new ConcurrentHashMap<>();

    public String texto(String catalogo, String clave, Idioma idioma, Object... argumentos) {
        if (castellano(catalogo).getProperty(clave) == null) {
            throw new TextoInexistente(catalogo, clave);
        }
        for (Idioma i : idioma.cadena()) {
            String t = propiedades(catalogo, i).getProperty(clave);
            if (t != null) {
                return argumentos.length == 0 ? t : new MessageFormat(t, i.locale()).format(argumentos);
            }
        }
        throw new TextoInexistente(catalogo, clave);
    }

    /** Nombres de los catálogos que hay en el classpath. */
    public Set<String> catalogos() {
        Set<String> r = new TreeSet<>();
        for (Resource f : recursos("classpath*:textos/*.properties")) {
            Matcher m = NOMBRE.matcher(f.getFilename() == null ? "" : f.getFilename());
            if (m.matches()) {
                r.add(m.group(1));
            }
        }
        return r;
    }

    /** Claves de otros idiomas que no existen en castellano ("idioma:clave"). Debe estar vacío. */
    public Set<String> clavesSinCastellano(String catalogo) {
        Set<String> r = new TreeSet<>();
        Properties es = castellano(catalogo);
        for (Idioma i : Idioma.values()) {
            if (i != Idioma.ES_ES) {
                propiedades(catalogo, i).stringPropertyNames().stream()
                        .filter(k -> es.getProperty(k) == null)
                        .forEach(k -> r.add(i.etiqueta() + ":" + k));
            }
        }
        return r;
    }

    private Properties castellano(String catalogo) {
        return propiedades(catalogo, Idioma.ES_ES);
    }

    private Properties propiedades(String catalogo, Idioma idioma) {
        return cargados.computeIfAbsent(catalogo + "." + idioma.etiqueta(), k -> {
            Properties p = new Properties();
            for (Resource f : recursos("classpath*:textos/" + k + ".properties")) {
                try (Reader r = new InputStreamReader(f.getInputStream(), StandardCharsets.UTF_8)) {
                    p.load(r);
                } catch (IOException e) {
                    throw new UncheckedIOException(e);
                }
            }
            return p;
        });
    }

    private static Resource[] recursos(String patron) {
        try {
            return new PathMatchingResourcePatternResolver().getResources(patron);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
