package app.mikraal.activities.api;

import java.util.UUID;

/** Package 11. The phones the current context's account receives push on. Of the account, not of a group. */
public interface Devices {

    /** @param id the installation's; registering it again renews the token */
    void register(UUID id, String platform, String token);

    void remove(UUID id);
}
