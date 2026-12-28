package app.mikraal.platform.push;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.SecureRandom;
import java.security.interfaces.ECPublicKey;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** RFC 8291 (message encryption for Web Push) over RFC 8188 ({@code aes128gcm}), in a single record. */
final class WebPushEncryption {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int RECORD = 4096;
    /** What every push service has to accept (RFC 8030) minus the header, the delimiter and the tag. */
    static final int MAX_PLAINTEXT = RECORD - 86 - 1 - 16;

    private WebPushEncryption() {
    }

    static byte[] encrypt(PushChannel.Subscription to, byte[] plaintext) {
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        return encrypt(to, plaintext, P256.generate(), salt);
    }

    /** The key pair and the salt are of this message only; they are only given to check against the RFC's example. */
    static byte[] encrypt(PushChannel.Subscription to, byte[] plaintext, KeyPair own, byte[] salt) {
        if (plaintext.length > MAX_PLAINTEXT) {
            throw new IllegalArgumentException("Too long for a push");
        }
        byte[] theirs = P256.decode(to.p256dh());
        byte[] ours = P256.bytes((ECPublicKey) own.getPublic());
        try {
            KeyAgreement ecdh = KeyAgreement.getInstance("ECDH");
            ecdh.init(own.getPrivate());
            ecdh.doPhase(P256.publicKey(theirs), true);
            byte[] ikm = hkdf(P256.decode(to.auth()), ecdh.generateSecret(), join(ascii("WebPush: info\0"), theirs, ours), 32);
            byte[] key = hkdf(salt, ikm, ascii("Content-Encoding: aes128gcm\0"), 16);
            byte[] nonce = hkdf(salt, ikm, ascii("Content-Encoding: nonce\0"), 12);
            Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
            aes.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
            // 2: the delimiter of the last record.
            byte[] sealed = aes.doFinal(join(plaintext, new byte[] {2}));
            byte[] header = ByteBuffer.allocate(21).put(salt).putInt(RECORD).put((byte) ours.length).array();
            return join(header, ours, sealed);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Could not encrypt a push", e);
        }
    }

    /** HKDF with SHA-256 (RFC 5869), up to 32 bytes: one block. */
    private static byte[] hkdf(byte[] salt, byte[] ikm, byte[] info, int length) throws GeneralSecurityException {
        return Arrays.copyOf(hmac(hmac(salt, ikm), join(info, new byte[] {1})), length);
    }

    private static byte[] hmac(byte[] key, byte[] data) throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        return mac.doFinal(data);
    }

    private static byte[] ascii(String s) {
        return s.getBytes(StandardCharsets.US_ASCII);
    }

    private static byte[] join(byte[]... parts) {
        ByteBuffer b = ByteBuffer.allocate(Arrays.stream(parts).mapToInt(p -> p.length).sum());
        for (byte[] p : parts) {
            b.put(p);
        }
        return b.array();
    }
}
