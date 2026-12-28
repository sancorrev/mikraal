package app.mikraal.activities.api;

import java.util.UUID;

/** Package 11. The browsers the current context's account receives push on (Web Push). Of the account, not of a group. */
public interface Devices {

    /**
     * @param id       chosen by the app for that browser; registering it again renews the subscription
     * @param endpoint only of a known push service: this server makes requests to it
     */
    void register(UUID id, String endpoint, String p256dh, String auth);

    void remove(UUID id);
}
