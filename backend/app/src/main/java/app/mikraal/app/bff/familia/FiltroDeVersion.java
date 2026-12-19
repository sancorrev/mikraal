package app.mikraal.app.bff.familia;

import app.mikraal.app.errores.Problemas;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;

/**
 * Toda /v1/familia/** lleva la cabecera (y en las rutas comunes se comprueba si viene) {@code Mikraal-App: android/1.4.0} (o {@code ios/…}). Si falta o está
 * mal formada: 400 {@code version-app-requerida}. Si la versión es anterior a la mínima de su plataforma: 426
 * {@code version-no-admitida} con la versión mínima, y la app enseña la actualización obligatoria. Va antes
 * de la seguridad, para que una app sin sesión también se entere. Contrato: parámetro VersionApp de comun.yaml.
 */
public class FiltroDeVersion extends OncePerRequestFilter {

    public static final String CABECERA = "Mikraal-App";
    static final String CODIGO_REQUERIDA = "version-app-requerida";
    static final String CODIGO_NO_ADMITIDA = "version-no-admitida";
    private static final Pattern FORMA = Pattern.compile("^(android|ios)/(\\d{1,6}\\.\\d{1,6}\\.\\d{1,6})(-[0-9A-Za-z.-]+)?(\\+[0-9A-Za-z.-]+)?$");

    private final Map<String, Version> minimas;
    private final JsonMapper json;

    public FiltroDeVersion(Map<String, Version> minimas, JsonMapper json) {
        this.minimas = Map.copyOf(minimas);
        this.json = json;
    }

    private static boolean esDeFamilia(HttpServletRequest peticion) {
        String ruta = peticion.getRequestURI().substring(peticion.getContextPath().length());
        return ruta.equals("/v1/familia") || ruta.startsWith("/v1/familia/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest peticion, HttpServletResponse respuesta, FilterChain cadena)
            throws ServletException, IOException {
        String valor = peticion.getHeader(CABECERA);
        // Fuera de /v1/familia (cuenta, sesión, archivos) la cabecera no es obligatoria, porque la web no la
        // envía; pero si viene, una app antigua también recibe el 426.
        if (valor == null && !esDeFamilia(peticion)) {
            cadena.doFilter(peticion, respuesta);
            return;
        }
        Matcher m = valor == null ? null : FORMA.matcher(valor.trim());
        if (m == null || !m.matches()) {
            escribir(respuesta, HttpStatus.BAD_REQUEST, CODIGO_REQUERIDA, Map.of());
            return;
        }
        String plataforma = m.group(1);
        Version version = Version.de(m.group(2), m.group(3) != null);
        Version minima = minimas.get(plataforma);
        if (minima == null || version.compareTo(minima) < 0) {
            escribir(respuesta, HttpStatus.UPGRADE_REQUIRED, CODIGO_NO_ADMITIDA,
                    Map.of("plataforma", plataforma, "versionMinima", minima == null ? "desconocida" : minima.toString()));
            return;
        }
        cadena.doFilter(peticion, respuesta);
    }

    private void escribir(HttpServletResponse respuesta, HttpStatus estado, String codigo, Map<String, Object> detalles)
            throws IOException {
        respuesta.setStatus(estado.value());
        respuesta.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        respuesta.getOutputStream().write(json.writeValueAsBytes(Problemas.de(estado, codigo, detalles)));
    }

    /** Versión semántica: mayor.menor.parche; una previa (1.0.0-beta) va antes que la final. */
    public record Version(int mayor, int menor, int parche, boolean previa) implements Comparable<Version> {

        public static Version de(String texto) {
            String[] p = texto.trim().split("-", 2);
            return de(p[0], p.length > 1);
        }

        static Version de(String numeros, boolean previa) {
            String[] n = numeros.split("\\.");
            if (n.length != 3) {
                throw new IllegalArgumentException("Versión no válida: " + numeros);
            }
            return new Version(Integer.parseInt(n[0]), Integer.parseInt(n[1]), Integer.parseInt(n[2]), previa);
        }

        @Override
        public int compareTo(Version o) {
            int c = Integer.compare(mayor, o.mayor);
            c = c != 0 ? c : Integer.compare(menor, o.menor);
            c = c != 0 ? c : Integer.compare(parche, o.parche);
            return c != 0 ? c : Boolean.compare(o.previa, previa);
        }

        @Override
        public String toString() {
            return mayor + "." + menor + "." + parche + (previa ? "-previa" : "");
        }
    }
}
