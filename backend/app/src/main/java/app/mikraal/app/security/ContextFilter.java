package app.mikraal.app.security;

import app.mikraal.access.api.Sessions;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Instant;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Sets the request {@link Context} from the already validated token and the server-side session: account and
 * active group, that of the web it comes from. The group never comes from a parameter, a header or the request body.
 */
class ContextFilter extends OncePerRequestFilter {

    static final String SESSION_CLOSED_CODE = "session-closed";
    static final String SECOND_FACTOR_CODE = "second-factor-required";

    private final Sessions sessions;
    private final SecondFactor secondFactor;
    private final tools.jackson.databind.json.JsonMapper json;

    ContextFilter(Sessions sessions, SecondFactor secondFactor, tools.jackson.databind.json.JsonMapper json) {
        this.sessions = sessions;
        this.secondFactor = secondFactor;
        this.json = json;
    }

    private void reject(HttpServletResponse res, org.springframework.http.HttpStatus status, String code) throws IOException {
        res.setStatus(status.value());
        res.setContentType(org.springframework.http.MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        res.getOutputStream().write(json.writeValueAsBytes(app.mikraal.app.errors.Problems.of(status, code)));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        if (!(SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken token)) {
            chain.doFilter(req, res);
            return;
        }
        Sessions.ResolvedSession s = sessions.resolve(token.getToken().getSubject(), token.getToken().getClaimAsString("sid"),
                SessionCookieFilter.web(req).map(Webs.Web::name));
        if (s.closed()) {
            reject(res, org.springframework.http.HttpStatus.UNAUTHORIZED, SESSION_CLOSED_CODE);
            return;
        }
        // The kraal web requires the second factor, also when calling the API directly.
        String path = req.getRequestURI().substring(req.getContextPath().length());
        if ((path.equals("/v1/kraal") || path.startsWith("/v1/kraal/")) && !secondFactor.active(token.getToken())) {
            reject(res, org.springframework.http.HttpStatus.FORBIDDEN, SECOND_FACTOR_CODE);
            return;
        }
        Context context = new Context(s.accountId().orElse(null), s.tenantId().orElse(null), null, signedInAt(token.getToken()));
        try {
            CurrentContext.with(context, () -> {
                try {
                    chain.doFilter(req, res);
                } catch (IOException e) {
                    throw new UncheckedIOException(e);
                } catch (ServletException e) {
                    throw new EnvelopeServlet(e);
                }
            });
        } catch (UncheckedIOException e) {
            throw e.getCause();
        } catch (EnvelopeServlet e) {
            throw (ServletException) e.getCause();
        }
    }

    /** The standard {@code auth_time} claim: renewing the token does not move it. */
    private static Instant signedInAt(Jwt jwt) {
        return jwt.getClaim("auth_time") instanceof Number seconds ? Instant.ofEpochSecond(seconds.longValue()) : jwt.getClaimAsInstant("auth_time");
    }

    private static final class EnvelopeServlet extends RuntimeException {
        EnvelopeServlet(ServletException e) {
            super(e);
        }
    }
}
