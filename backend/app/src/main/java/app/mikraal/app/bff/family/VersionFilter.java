package app.mikraal.app.bff.family;

import app.mikraal.app.errors.Problems;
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
 * Every /v1/family/** request carries the header (and on common routes it is checked if present) {@code Mikraal-App: android/1.4.0} (or {@code ios/…}). If it is missing or
 * malformed: 400 {@code app-version-required}. If the version is below its platform minimum: 426
 * {@code app-version-unsupported} with the minimum version, and the app shows the mandatory update. It runs before
 * security, so that an app without a session finds out too. Contract: VersionApp parameter in common.yaml.
 */
public class VersionFilter extends OncePerRequestFilter {

    public static final String HEADER = "Mikraal-App";
    static final String REQUIRED_CODE = "app-version-required";
    static final String UNSUPPORTED_CODE = "app-version-unsupported";
    private static final Pattern FORM = Pattern.compile("^(android|ios)/(\\d{1,6}\\.\\d{1,6}\\.\\d{1,6})(-[0-9A-Za-z.-]+)?(\\+[0-9A-Za-z.-]+)?$");

    private final Map<String, Version> minimums;
    private final JsonMapper json;

    public VersionFilter(Map<String, Version> minimums, JsonMapper json) {
        this.minimums = Map.copyOf(minimums);
        this.json = json;
    }

    private static boolean isFamily(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return path.equals("/v1/family") || path.startsWith("/v1/family/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String value = request.getHeader(HEADER);
        // Outside /v1/family (account, session, files) the header is not mandatory, because the web does not
        // send it; but if present, an old app also gets the 426.
        if (value == null && !isFamily(request)) {
            chain.doFilter(request, response);
            return;
        }
        Matcher m = value == null ? null : FORM.matcher(value.trim());
        if (m == null || !m.matches()) {
            write(response, HttpStatus.BAD_REQUEST, REQUIRED_CODE, Map.of());
            return;
        }
        String platform = m.group(1);
        Version version = Version.of(m.group(2), m.group(3) != null);
        Version min = minimums.get(platform);
        if (min == null || version.compareTo(min) < 0) {
            write(response, HttpStatus.UPGRADE_REQUIRED, UNSUPPORTED_CODE,
                    Map.of("platform", platform, "minVersion", min == null ? "unknown" : min.toString()));
            return;
        }
        chain.doFilter(request, response);
    }

    private void write(HttpServletResponse response, HttpStatus status, String code, Map<String, Object> details)
            throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.getOutputStream().write(json.writeValueAsBytes(Problems.of(status, code, details)));
    }

    /** Semantic version: major.minor.patch; a pre-release (1.0.0-beta) sorts before the final one. */
    public record Version(int major, int minor, int patch, boolean prerelease) implements Comparable<Version> {

        public static Version of(String text) {
            String[] p = text.trim().split("-", 2);
            return of(p[0], p.length > 1);
        }

        static Version of(String numbers, boolean prerelease) {
            String[] n = numbers.split("\\.");
            if (n.length != 3) {
                throw new IllegalArgumentException("Invalid version: " + numbers);
            }
            return new Version(Integer.parseInt(n[0]), Integer.parseInt(n[1]), Integer.parseInt(n[2]), prerelease);
        }

        @Override
        public int compareTo(Version other) {
            int c = Integer.compare(major, other.major);
            c = c != 0 ? c : Integer.compare(minor, other.minor);
            c = c != 0 ? c : Integer.compare(patch, other.patch);
            return c != 0 ? c : Boolean.compare(other.prerelease, prerelease);
        }

        @Override
        public String toString() {
            return major + "." + minor + "." + patch + (prerelease ? "-preview" : "");
        }
    }
}
