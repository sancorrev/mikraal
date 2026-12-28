package app.mikraal.app.security;

import app.mikraal.access.api.WebSessions;
import app.mikraal.app.errors.Problems;
import app.mikraal.app.security.Webs.Web;
import app.mikraal.platform.errors.BusinessError;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;

/**
 * Turns the session cookie of a web into its access token, before the token is validated as any other: from there on
 * there is a single path, with the same checks (signature, closed session, second factor). A request that already brings
 * a token is not touched, unless it also brings a cookie: then it is rejected, instead of choosing one.
 *
 * <p>What the cookie lets change is protected from other sites with the {@code Origin} header, which every browser
 * sends and no page can forge: it has to be that web's.
 */
public class SessionCookieFilter extends OncePerRequestFilter {

    static final String CROSS_SITE_CODE = "cross-site-request";
    private static final String SESSION_PATH = "/v1/session";
    private static final Set<String> SAFE = Set.of("GET", "HEAD", "OPTIONS", "TRACE");
    private static final String STATUS = SessionCookieFilter.class.getName() + ".status";
    private static final String TOKEN = SessionCookieFilter.class.getName() + ".token";
    private static final String WEB = SessionCookieFilter.class.getName() + ".web";

    /** What came of the cookie. */
    public enum Status { NONE, OPEN, OVER, UNAVAILABLE }

    private final Webs webs;
    private final WebSessions sessions;
    private final JsonMapper json;

    SessionCookieFilter(Webs webs, WebSessions sessions, JsonMapper json) {
        this.webs = webs;
        this.sessions = sessions;
        this.json = json;
    }

    public static Status status(HttpServletRequest request) {
        return request.getAttribute(STATUS) instanceof Status s ? s : Status.NONE;
    }

    /** The web whose cookie the request brings, if any. */
    public static Optional<Web> web(HttpServletRequest request) {
        return Optional.ofNullable((Web) request.getAttribute(WEB));
    }

    static String token(HttpServletRequest request) {
        return (String) request.getAttribute(TOKEN);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        List<Web> candidates = webs.all().stream().filter(w -> hasCookie(request, w)).filter(w -> serves(w, path)).toList();
        String origin = request.getHeader(HttpHeaders.ORIGIN);
        if (candidates.size() > 1) {
            // Only possible with several webs on the same domain, as locally.
            candidates = candidates.stream().filter(w -> w.origin().equals(origin)).toList();
            if (candidates.isEmpty()) {
                reject(response, HttpStatus.BAD_REQUEST, "invalid-request");
                return;
            }
        }
        if (candidates.isEmpty()) {
            chain.doFilter(request, response);
            return;
        }
        Web web = candidates.getFirst();
        if (request.getHeader(HttpHeaders.AUTHORIZATION) != null) {
            reject(response, HttpStatus.BAD_REQUEST, "invalid-request");
            return;
        }
        if (!SAFE.contains(request.getMethod()) && !web.origin().equals(origin)) {
            reject(response, HttpStatus.FORBIDDEN, CROSS_SITE_CODE);
            return;
        }
        request.setAttribute(WEB, web);
        if (needsToken(request, path)) {
            SessionCookies.SESSION.read(request, web).ifPresent(id -> open(request, web, id));
        }
        chain.doFilter(request, response);
    }

    private void open(HttpServletRequest request, Web web, String id) {
        try {
            Optional<String> token = sessions.accessToken(web.name(), id);
            request.setAttribute(TOKEN, token.orElse(null));
            request.setAttribute(STATUS, token.isPresent() ? Status.OPEN : Status.OVER);
        } catch (BusinessError e) {
            // The provider does not answer. What needs no session goes on; the rest gets this and not a 401.
            request.setAttribute(STATUS, Status.UNAVAILABLE);
        }
    }

    private static boolean hasCookie(HttpServletRequest request, Web web) {
        return SessionCookies.SESSION.read(request, web).isPresent();
    }

    /** A web's session is only for its own API and the common one. */
    private static boolean serves(Web web, String path) {
        return List.of("family", "kraal").stream().filter(n -> !n.equals(web.name()))
                .noneMatch(other -> path.equals("/v1/" + other) || path.startsWith("/v1/" + other + "/"));
    }

    /** Signing in, coming back and closing work with the cookie itself, whatever state the session is in. */
    private static boolean needsToken(HttpServletRequest request, String path) {
        return !path.equals(SESSION_PATH + "/sign-in") && !path.equals(WebSessions.CALLBACK_PATH)
               && !(path.equals(SESSION_PATH) && request.getMethod().equals("DELETE"));
    }

    private void reject(HttpServletResponse response, HttpStatus status, String code) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.getOutputStream().write(json.writeValueAsBytes(Problems.of(status, code)));
    }
}
