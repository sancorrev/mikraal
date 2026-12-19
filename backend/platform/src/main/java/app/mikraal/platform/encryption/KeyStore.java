package app.mikraal.platform.encryption;

/**
 * Master key of the envelope encryption. Wraps and unwraps the data keys; the master key never
 * leaves this place. In production, a KMS (pending); in development, {@link LocalKeyStore}.
 */
public interface KeyStore {

    /**
     * @param dataKey plaintext data key
     * @param context context authenticated with the key (group and round): a wrapped key copied to
     *                another group cannot be unwrapped
     */
    byte[] wrap(byte[] dataKey, String context);

    byte[] unwrap(byte[] wrappedKey, String context);
}
