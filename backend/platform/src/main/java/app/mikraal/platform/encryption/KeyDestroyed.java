package app.mikraal.platform.encryption;

import app.mikraal.platform.errors.BusinessError;

/** Encryption attempted with the key of an already destroyed round. */
public class KeyDestroyed extends BusinessError {

    public KeyDestroyed() {
        super("round-key-destroyed", 409);
    }
}
