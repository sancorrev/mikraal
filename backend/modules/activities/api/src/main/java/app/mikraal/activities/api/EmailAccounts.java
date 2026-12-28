package app.mikraal.activities.api;

import java.net.URI;
import java.time.Instant;
import java.util.List;

/**
 * Package 11. The mailbox a group's email leaves from. Only the group coordination, checked here. Nothing here returns
 * a credential.
 */
public interface EmailAccounts {

    /** @param status {@code none}, {@code connected} or {@code disconnected} */
    record Account(String status, String provider, String address, Instant connectedAt, Instant disconnectedAt,
                   List<String> providers) {
    }

    record Start(URI authorizationUrl, Instant expiresAt) {
        @Override
        public String toString() {
            return "Start[hidden]";
        }
    }

    Account mine();

    Start connect(String provider);

    Account complete(String state, String code);

    Account disconnect();
}
