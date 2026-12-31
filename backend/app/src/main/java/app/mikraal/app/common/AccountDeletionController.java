package app.mikraal.app.common;

import java.util.List;
import java.util.UUID;

import app.mikraal.access.api.AccountDeletion;
import app.mikraal.app.security.SessionCookieFilter;
import app.mikraal.app.security.SessionCookies;
import app.mikraal.groups.api.AccountImpact;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/** Package 14. Deleting the account: first what it would mean in each group, then doing it. Contract: access.yaml. */
@RestController
class AccountDeletionController {

    record AffectedPerson(UUID id, String name, boolean isMe, boolean inGroup, boolean onlyGuardian) {
    }

    record AffectedGroup(UUID groupId, String groupName, List<AffectedPerson> people, boolean onlyCoordinator) {
    }

    record AccountDeletionPreview(List<AffectedGroup> groups) {
    }

    private final AccountDeletion deletion;
    private final AccountImpact impact;

    AccountDeletionController(AccountDeletion deletion, AccountImpact impact) {
        this.deletion = deletion;
        this.impact = impact;
    }

    @GetMapping(path = "/v1/accounts/me/deletion", produces = "application/json")
    AccountDeletionPreview preview() {
        return new AccountDeletionPreview(impact.mine().stream().map(g -> new AffectedGroup(g.id(), g.name(), g.people().stream()
                .map(p -> new AffectedPerson(p.id(), p.name(), p.isMe(), p.inGroup(), p.onlyGuardian())).toList(), g.onlyCoordinator())).toList());
    }

    @PostMapping(path = "/v1/accounts/me/deletion")
    ResponseEntity<Void> delete(HttpServletRequest request) {
        deletion.deleteMine();
        ResponseEntity.HeadersBuilder<?> response = ResponseEntity.noContent();
        SessionCookieFilter.web(request).ifPresent(web -> {
            for (SessionCookies c : SessionCookies.values()) {
                response.header(HttpHeaders.SET_COOKIE, c.clear(web));
            }
        });
        return response.build();
    }
}
