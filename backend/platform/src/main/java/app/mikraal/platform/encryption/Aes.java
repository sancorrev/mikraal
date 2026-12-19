package app.mikraal.platform.encryption;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** AES-256-GCM with a random 12-byte IV in front of the ciphertext. */
final class Aes {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int IV = 12;
    private static final int LABEL_BITS = 128;

    private Aes() {
    }

    static byte[] newKey() {
        byte[] k = new byte[32];
        RANDOM.nextBytes(k);
        return k;
    }

    static byte[] encrypt(byte[] key, byte[] claro, String aad) {
        try {
            byte[] iv = new byte[IV];
            RANDOM.nextBytes(iv);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(LABEL_BITS, iv));
            c.updateAAD(aad.getBytes(StandardCharsets.UTF_8));
            byte[] ct = c.doFinal(claro);
            return ByteBuffer.allocate(IV + ct.length).put(iv).put(ct).array();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Encryption failed", e);
        }
    }

    static byte[] decrypt(byte[] key, byte[] encryption, String aad) throws GeneralSecurityException {
        if (encryption.length < IV + LABEL_BITS / 8) {
            throw new GeneralSecurityException("Ciphertext too short");
        }
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(LABEL_BITS, encryption, 0, IV));
        c.updateAAD(aad.getBytes(StandardCharsets.UTF_8));
        return c.doFinal(encryption, IV, encryption.length - IV);
    }
}
