package app.mikraal.app.bff.kraal;

import app.mikraal.activities.api.EmailAccounts;
import app.mikraal.platform.errors.BusinessError;
import java.net.URI;
import java.time.Instant;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Package 11. The mailbox the group's email leaves from. The code and the state only pass through: never logged. */
@RestController
class EmailAccountController {

    record EmailAccount(String status, String provider, String address, Instant connectedAt, Instant disconnectedAt,
                        List<String> providers) {
    }

    record EmailAccountRequest(String provider) {
    }

    record EmailAccountAuthorization(URI authorizationUrl, Instant expiresAt) {
    }

    record EmailAccountCompletion(String state, String code) {
        @Override
        public String toString() {
            return "EmailAccountCompletion[hidden]";
        }
    }

    private final EmailAccounts accounts;

    EmailAccountController(EmailAccounts accounts) {
        this.accounts = accounts;
    }

    @GetMapping(path = "/v1/kraal/email-account", produces = "application/json")
    EmailAccount view() {
        return view(accounts.mine());
    }

    @DeleteMapping(path = "/v1/kraal/email-account", produces = "application/json")
    EmailAccount disconnect() {
        return view(accounts.disconnect());
    }

    @PostMapping(path = "/v1/kraal/email-account/connect", consumes = "application/json", produces = "application/json")
    ResponseEntity<EmailAccountAuthorization> connect(@RequestBody EmailAccountRequest body) {
        EmailAccounts.Start s = accounts.connect(body == null ? null : body.provider());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new EmailAccountAuthorization(s.authorizationUrl(), s.expiresAt()));
    }

    @PostMapping(path = "/v1/kraal/email-account/complete", consumes = "application/json", produces = "application/json")
    EmailAccount complete(@RequestBody EmailAccountCompletion body) {
        if (body == null) {
            throw new BusinessError("invalid-request", 400);
        }
        return view(accounts.complete(body.state(), body.code()));
    }

    private static EmailAccount view(EmailAccounts.Account a) {
        return new EmailAccount(a.status(), a.provider(), a.address(), a.connectedAt(), a.disconnectedAt(), a.providers());
    }
}
