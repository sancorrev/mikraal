package app.mikraal.app.common;

import app.mikraal.access.api.Terms;
import app.mikraal.access.api.Accounts;
import app.mikraal.access.api.Sessions;
import app.mikraal.app.security.SecondFactor;
import app.mikraal.app.security.SessionCookieFilter;
import app.mikraal.app.security.Webs;
import app.mikraal.groups.api.Groups;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.errors.BusinessError;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Account, session and terms (package 02), common to the app and the web. It only composes: rules and
 * permissions live in access and groups. Contract: contracts/openapi/access.yaml.
 */
@RestController
class AccountsController {

    record AccountSignup(UUID id, Boolean adult, String termsVersion, String language) {
    }

    record DataChange(String name, String surnames, String phone, String language) {
    }

    record ContextChange(UUID groupId) {
    }

    private static final java.util.regex.Pattern PHONE = java.util.regex.Pattern.compile("^\\+?[0-9 ]{9,20}$");

    private final Accounts accounts;
    private final Sessions sessions;
    private final Terms terms;
    private final Groups groups;
    private final SecondFactor secondFactor;

    AccountsController(Accounts accounts, Sessions sessions, Terms terms, Groups groups, SecondFactor secondFactor) {
        this.accounts = accounts;
        this.sessions = sessions;
        this.terms = terms;
        this.groups = groups;
        this.secondFactor = secondFactor;
    }

    @GetMapping(path = "/v1/terms/current", produces = "application/json")
    Terms.Current currentTerms() {
        return terms.current();
    }

    @PostMapping(path = "/v1/accounts", consumes = "application/json", produces = "application/json")
    ResponseEntity<Map<String, Object>> completeRegistration(@AuthenticationPrincipal Jwt jwt, @RequestBody AccountSignup registration) {
        if (registration == null || registration.id() == null || registration.adult() == null || registration.termsVersion() == null) {
            throw new BusinessError("invalid-request", 400);
        }
        // Email and verification come from the validated token, never from the body.
        Accounts.SignupResult r = accounts.completeRegistration(jwt.getSubject(), new Accounts.Registration(registration.id(),
                jwt.getClaimAsString("email"), Boolean.TRUE.equals(jwt.getClaimAsBoolean("email_verified")),
                registration.adult(), registration.termsVersion(), registration.language()));
        return ResponseEntity.status(r.created() ? HttpStatus.CREATED : HttpStatus.OK).body(account(r.account()));
    }

    @GetMapping(path = "/v1/accounts/me", produces = "application/json")
    Map<String, Object> me() {
        return account(accounts.me());
    }

    @PatchMapping(path = "/v1/accounts/me", consumes = "application/json", produces = "application/json")
    Map<String, Object> changeMyData(@RequestBody DataChange change) {
        if (change == null || (change.name() == null && change.surnames() == null && change.phone() == null
                               && change.language() == null)
            || !length(change.name(), 80) || !length(change.surnames(), 120)
            || (change.phone() != null && !PHONE.matcher(change.phone()).matches())) {
            throw new BusinessError("invalid-request", 400);
        }
        return account(accounts.changeMyData(new Accounts.DataChange(change.name(), change.surnames(),
                change.phone(), change.language())));
    }

    private static boolean length(String s, int max) {
        return s == null || (!s.isBlank() && s.strip().length() <= max);
    }

    @GetMapping(path = "/v1/accounts/me/contexts", produces = "application/json")
    Map<String, Object> contexts(@AuthenticationPrincipal Jwt jwt) {
        accounts.me();
        List<Map<String, Object>> list = accounts.myLinks().stream()
                .map(v -> groups.linkSummary(v.tenantId(), v.personId()))
                .collect(java.util.stream.Collectors.toMap(Groups.LinkSummary::groupId, r -> r,
                        (a, b) -> new Groups.LinkSummary(a.groupId(), a.groupName(), a.family() || b.family(),
                                a.kraal() || b.kraal()), LinkedHashMap::new))
                .values().stream()
                .map(r -> Map.<String, Object>of("groupId", r.groupId(), "groupName", r.groupName(),
                        "family", r.family(), "kraal", r.kraal()))
                .toList();
        Map<String, Object> response = new LinkedHashMap<>();
        CurrentContext.tenantId().ifPresent(t -> response.put("activeGroupId", t));
        response.put("secondFactorActive", secondFactor.active(jwt));
        response.put("contexts", list);
        return response;
    }

    @PutMapping(path = "/v1/session/context", consumes = "application/json", produces = "application/json")
    Map<String, Object> setGroup(@AuthenticationPrincipal Jwt jwt, @RequestBody ContextChange change,
                                 HttpServletRequest request) {
        if (change == null || change.groupId() == null) {
            throw new BusinessError("invalid-request", 400);
        }
        UUID account = accounts.me().id();
        // Which web it is comes from its validated cookie, never from the body.
        sessions.setGroup(account, jwt.getClaimAsString("sid"), SessionCookieFilter.web(request).map(Webs.Web::name),
                change.groupId());
        // The response already reflects the group just set.
        return CurrentContext.with(app.mikraal.platform.context.Context.ofAccount(account, change.groupId()),
                () -> contexts(jwt));
    }

    @DeleteMapping("/v1/accounts/me/sessions")
    ResponseEntity<Void> closeAll() {
        accounts.closeAllMySessions();
        return ResponseEntity.noContent().build();
    }

    static Map<String, Object> account(Accounts.View c) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", c.id());
        r.put("email", c.email());
        if (c.name() != null) {
            r.put("name", c.name());
        }
        if (c.surnames() != null) {
            r.put("surnames", c.surnames());
        }
        if (c.phone() != null) {
            r.put("phone", c.phone());
        }
        r.put("language", c.language());
        r.put("dataComplete", c.name() != null && c.surnames() != null);
        r.put("terms", Map.of("version", c.termsVersion(), "acceptedAt", c.termsAcceptedAt().toString()));
        r.put("version", c.version());
        return r;
    }
}
