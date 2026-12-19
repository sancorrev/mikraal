package app.mikraal.platform.encryption;

import java.security.GeneralSecurityException;
import java.util.Base64;

/**
 * Local master key, for development and tests. Configured in base64 (32 bytes) and only exists in the local
 * profile: in any other environment the application does not start without a KMS adapter.
 */
public final class LocalKeyStore implements KeyStore {

    private final byte[] master;

    public LocalKeyStore(String masterBase64) {
        this.master = Base64.getDecoder().decode(masterBase64);
        if (master.length != 32) {
            throw new IllegalArgumentException("The local master key must be 32 bytes");
        }
    }

    @Override
    public byte[] wrap(byte[] dataKey, String context) {
        return Aes.encrypt(master, dataKey, "envelope|" + context);
    }

    @Override
    public byte[] unwrap(byte[] wrappedKey, String context) {
        try {
            return Aes.decrypt(master, wrappedKey, "envelope|" + context);
        } catch (GeneralSecurityException e) {
            throw new UnreadableData();
        }
    }
}
