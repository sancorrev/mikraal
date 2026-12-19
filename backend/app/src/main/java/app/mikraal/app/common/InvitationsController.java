package app.mikraal.app.common;

import app.mikraal.access.api.EmailNotVerified;
import app.mikraal.groups.api.Invitations;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 03. The account's invitations, common to the app and the web. The verified email comes from the validated token
 * (claims {@code email} and {@code email_verified}), never from the body. The rules live in the groups module.
 */
@RestController
class InvitationsController {

    record InvitationResponse(UUID invitationId) {
    }

    private final Invitations invitations;

    InvitationsController(Invitations invitations) {
        this.invitations = invitations;
    }

    @GetMapping(path = "/v1/invitations", produces = "application/json")
    Map<String, List<Invitations.Pending>> mine(@AuthenticationPrincipal Jwt jwt) {
        return Map.of("invitations", invitations.mine(emailVerified(jwt)));
    }

    @PostMapping(path = "/v1/invitations/accept", consumes = "application/json", produces = "application/json")
    Invitations.Accepted accept(@AuthenticationPrincipal Jwt jwt, @RequestBody InvitationResponse r) {
        return invitations.accept(id(r), emailVerified(jwt));
    }

    @PostMapping(path = "/v1/invitations/reject", consumes = "application/json")
    ResponseEntity<Void> reject(@AuthenticationPrincipal Jwt jwt, @RequestBody InvitationResponse r) {
        invitations.reject(id(r), emailVerified(jwt));
        return ResponseEntity.noContent().build();
    }

    private static UUID id(InvitationResponse r) {
        if (r == null || r.invitationId() == null) {
            throw new app.mikraal.platform.errors.BusinessError("invalid-request", 400);
        }
        return r.invitationId();
    }

    static String emailVerified(Jwt jwt) {
        String email = jwt == null ? null : jwt.getClaimAsString("email");
        if (email == null || !Boolean.TRUE.equals(jwt.getClaimAsBoolean("email_verified"))) {
            throw new EmailNotVerified();
        }
        return email;
    }
}
