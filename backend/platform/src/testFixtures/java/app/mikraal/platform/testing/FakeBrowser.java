package app.mikraal.platform.testing;

import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Package 11. The browser's side of a Web Push subscription: its keys, and how it opens what arrives. Written apart from
 * the code that encrypts, from RFC 8188 and RFC 8291.
 */
public final class FakeBrowser {

    /** What a push service would give Chrome. Nothing is ever sent there: the tests' channel only records. */
    public static final String SERVICE = "https://fcm.googleapis.com/fcm/send/";

    private final KeyPair keys;
    private final byte[] auth = new byte[16];

    public FakeBrowser() {
        try {
            KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
            g.initialize(new ECGenParameterSpec("secp256r1"));
            keys = g.generateKeyPair();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
        new SecureRandom().nextBytes(auth);
    }

    public String p256dh() {
        return base64(point((ECPublicKey) keys.getPublic()));
    }

    public String auth() {
        return base64(auth);
    }

    /** The body with which a new browser registers that endpoint. */
    public static String registration(String endpoint) {
        FakeBrowser b = new FakeBrowser();
        return registration(endpoint, b.p256dh(), b.auth());
    }

    public static String registration(String endpoint, String p256dh, String auth) {
        return "{\"endpoint\":\"" + endpoint + "\",\"keys\":{\"p256dh\":\"" + p256dh + "\",\"auth\":\"" + auth + "\"}}";
    }

    /** Opens an {@code aes128gcm} body of a single record; it fails if it was not for this browser. */
    public String open(byte[] body) throws GeneralSecurityException {
        ByteBuffer b = ByteBuffer.wrap(body);
        byte[] salt = take(b, 16);
        int record = b.getInt();
        byte[] sender = take(b, b.get());
        byte[] sealed = take(b, b.remaining());
        if (sealed.length > record) {
            throw new GeneralSecurityException("More than one record");
        }
        KeyAgreement ecdh = KeyAgreement.getInstance("ECDH");
        ecdh.init(keys.getPrivate());
        ecdh.doPhase(key(sender), true);
        Mac m = mac(auth);
        byte[] prk = m.doFinal(ecdh.generateSecret());
        m = mac(prk);
        m.update("WebPush: info".getBytes(StandardCharsets.US_ASCII));
        m.update((byte) 0);
        m.update(point((ECPublicKey) keys.getPublic()));
        m.update(sender);
        m.update((byte) 1);
        prk = mac(salt).doFinal(m.doFinal());
        Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
        aes.init(Cipher.DECRYPT_MODE, new SecretKeySpec(derive(prk, "aes128gcm", 16), "AES"),
                new GCMParameterSpec(128, derive(prk, "nonce", 12)));
        byte[] plain = aes.doFinal(sealed);
        int end = plain.length - 1;
        while (plain[end] == 0) {
            end--;
        }
        if (plain[end] != 2) {
            throw new GeneralSecurityException("Not the last record");
        }
        return new String(plain, 0, end, StandardCharsets.UTF_8);
    }

    private static byte[] derive(byte[] prk, String what, int length) throws GeneralSecurityException {
        Mac m = mac(prk);
        m.update(("Content-Encoding: " + what).getBytes(StandardCharsets.US_ASCII));
        m.update(new byte[] {0, 1});
        return java.util.Arrays.copyOf(m.doFinal(), length);
    }

    private static Mac mac(byte[] key) throws GeneralSecurityException {
        Mac m = Mac.getInstance("HmacSHA256");
        m.init(new SecretKeySpec(key, "HmacSHA256"));
        return m;
    }

    private static byte[] take(ByteBuffer b, int n) {
        byte[] r = new byte[n];
        b.get(r);
        return r;
    }

    /** A public key of P-256 from its 65 bytes. */
    public PublicKey key(byte[] point) throws GeneralSecurityException {
        ByteBuffer b = ByteBuffer.wrap(point, 1, 64);
        ECPoint w = new ECPoint(new BigInteger(1, take(b, 32)), new BigInteger(1, take(b, 32)));
        return KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(w, ((ECPublicKey) keys.getPublic()).getParams()));
    }

    private static byte[] point(ECPublicKey k) {
        String hex = "04" + hex(k.getW().getAffineX()) + hex(k.getW().getAffineY());
        return java.util.HexFormat.of().parseHex(hex);
    }

    private static String hex(BigInteger n) {
        String h = n.toString(16);
        return "0".repeat(64 - h.length()) + h;
    }

    private static String base64(byte[] b) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }
}
