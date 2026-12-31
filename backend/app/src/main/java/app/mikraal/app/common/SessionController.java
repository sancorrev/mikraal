package app.mikraal.app.common;

import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.SignupPending;
import app.mikraal.access.api.WebSessions;
import app.mikraal.app.security.SessionCookieFilter;
import app.mikraal.app.security.SessionCookies;
import app.mikraal.app.security.Webs;
import app.mikraal.app.security.Webs.Web;
import app.mikraal.platform.errors.BusinessError;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The session of a browser (package 02, D8), common to both webs. It only handles cookies and addresses: the session and
 * the provider are the access module's. Contract: contracts/openapi/access.yaml.
 */
@RestController
class SessionController {

    record SignInStart(String intent, String returnTo) {
    }

    /** A path of the web, as the contract says: no address, query or fragment, so it cannot lead anywhere else. */
    private static final Pattern RETURN = Pattern.compile("^(/[A-Za-z0-9_-]+)+$");
    private static final int MAX_RETURN = 200;
    /** Longer than an attempt: whoever leaves it halfway and comes back another day still gets to their group. */
    private static final Duration RETURN_VALIDITY = Duration.ofDays(7);

    private final WebSessions sessions;
    private final Accounts accounts;
    private final Webs webs;

    SessionController(WebSessions sessions, Accounts accounts, Webs webs) {
        this.sessions = sessions;
        this.accounts = accounts;
        this.webs = webs;
    }

    @GetMapping(path = "/v1/session", produces = "application/json")
    ResponseEntity<Map<String, Object>> state(@AuthenticationPrincipal Jwt jwt, HttpServletRequest request) {
        SessionCookieFilter.Status status = SessionCookieFilter.status(request);
        if (status == SessionCookieFilter.Status.UNAVAILABLE) {
            throw new BusinessError("unavailable", 503);
        }
        Optional<Web> web = SessionCookieFilter.web(request);
        Map<String, Object> body = new LinkedHashMap<>();
        ResponseEntity.BodyBuilder response = ResponseEntity.ok();
        if (jwt == null) {
            body.put("stage", "anonymous");
            if (status == SessionCookieFilter.Status.OVER) {
                body.put("ended", true);
                web.ifPresent(w -> response.header(HttpHeaders.SET_COOKIE, SessionCookies.SESSION.clear(w)));
            }
            return response.body(body);
        }
        Optional<Map<String, Object>> account = account();
        String stage = account.map(a -> Boolean.TRUE.equals(a.get("dataComplete")) ? "signed-in" : "details").orElse("signup");
        body.put("stage", stage);
        account.ifPresent(a -> body.put("account", a));
        if (stage.equals("signed-in")) {
            web.ifPresent(w -> returnTo(request, w).ifPresent(path -> {
                body.put("returnTo", path);
                response.header(HttpHeaders.SET_COOKIE, SessionCookies.RETURN.clear(w));
            }));
        }
        return response.body(body);
    }

    private Optional<Map<String, Object>> account() {
        try {
            return Optional.of(AccountsController.account(accounts.me()));
        } catch (SignupPending e) {
            return Optional.empty();
        }
    }

    @PostMapping(path = "/v1/session/sign-in", consumes = "application/json", produces = "application/json")
    ResponseEntity<Map<String, Object>> start(@RequestBody SignInStart start, HttpServletRequest request) {
        Web web = webs.ofOrigin(request.getHeader(HttpHeaders.ORIGIN)).orElseThrow(() -> new BusinessError("cross-site-request", 403));
        WebSessions.Intent intent = switch (start.intent() == null ? "" : start.intent()) {
            case "sign-in" -> WebSessions.Intent.SIGN_IN;
            case "sign-in-again" -> WebSessions.Intent.SIGN_IN_AGAIN;
            case "sign-up" -> WebSessions.Intent.SIGN_UP;
            default -> throw new BusinessError("invalid-request", 400);
        };
        WebSessions.Started started = sessions.start(web.name(), intent);
        ResponseEntity.BodyBuilder response = ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, SessionCookies.ATTEMPT.set(web, started.attempt(), started.validity()));
        valid(start.returnTo()).ifPresent(path ->
                response.header(HttpHeaders.SET_COOKIE, SessionCookies.RETURN.set(web, path, RETURN_VALIDITY)));
        return response.body(Map.of("authorizationUrl", started.authorizationUrl()));
    }

    @GetMapping(path = WebSessions.CALLBACK_PATH)
    ResponseEntity<Void> finish(@RequestParam(required = false) String state, @RequestParam(required = false) String code,
                                @RequestParam(required = false) String iss, HttpServletRequest request) {
        Optional<Web> started = webs.withCookie(SessionCookies.ATTEMPT, request).stream().findFirst();
        if (started.isEmpty()) {
            // Not started in this browser, or already finished (the page was reloaded): the web asks what step this is.
            Web web = webs.forwardedBy(request).or(() -> webs.all().stream().findFirst()).orElseThrow(() -> new BusinessError("not-found", 404));
            return redirect(web, "sign-in-failed").build();
        }
        Web web = started.get();
        try {
            WebSessions.Opened opened = sessions.finish(web.name(), SessionCookies.ATTEMPT.read(request, web).orElseThrow(),
                    new WebSessions.Answer(state, code, iss), SessionCookies.SESSION.read(request, web));
            return redirect(web, null)
                    .header(HttpHeaders.SET_COOKIE, SessionCookies.SESSION.set(web, opened.session(), opened.validity()))
                    .header(HttpHeaders.SET_COOKIE, SessionCookies.ATTEMPT.clear(web)).build();
        } catch (BusinessError e) {
            return redirect(web, e.code()).build();
        }
    }

    /** Always the web's own landing page. The address the browser leaves behind carries the code: no referrer. */
    private static ResponseEntity.BodyBuilder redirect(Web web, String error) {
        URI to = error == null ? web.landing() : URI.create(web.landing() + "?error=" + error);
        return ResponseEntity.status(HttpStatus.FOUND).location(to).header("Referrer-Policy", "no-referrer");
    }

    @DeleteMapping("/v1/session")
    ResponseEntity<Void> close(HttpServletRequest request) {
        ResponseEntity.HeadersBuilder<?> response = ResponseEntity.noContent();
        SessionCookieFilter.web(request).ifPresent(web -> {
            SessionCookies.SESSION.read(request, web).ifPresent(id -> sessions.close(web.name(), id));
            for (SessionCookies c : SessionCookies.values()) {
                response.header(HttpHeaders.SET_COOKIE, c.clear(web));
            }
        });
        return response.build();
    }

    private static Optional<String> returnTo(HttpServletRequest request, Web web) {
        return SessionCookies.RETURN.read(request, web).flatMap(SessionController::valid);
    }

    private static Optional<String> valid(String path) {
        return path != null && path.length() <= MAX_RETURN && RETURN.matcher(path).matches() && !path.startsWith("/v1/")
                ? Optional.of(path) : Optional.empty();
    }
}
