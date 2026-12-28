package app.mikraal.platform.push;

import java.math.BigInteger;
import java.security.AlgorithmParameters;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECFieldFp;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPrivateKeySpec;
import java.security.spec.ECPublicKeySpec;
import java.util.Arrays;
import java.util.Base64;

/** The keys of Web Push: points of P-256 without compressing (65 bytes) and base64url without padding. */
public final class P256 {

    public static final int POINT_LENGTH = 65;
    public static final int AUTH_LENGTH = 16;
    private static final ECParameterSpec CURVE = curve();

    private P256() {
    }

    /** The {@code p256dh} of a subscription: a point that really is on the curve. */
    public static boolean isPublicKey(String text) {
        try {
            publicKey(decode(text));
            return true;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    /** The {@code auth} of a subscription. */
    public static boolean isAuth(String text) {
        try {
            return decode(text).length == AUTH_LENGTH;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    /** Only without padding, as browsers write it: never two texts for the same bytes. */
    static byte[] decode(String text) {
        if (text == null || text.length() > 200) {
            throw new IllegalArgumentException("Not a key");
        }
        byte[] b = Base64.getUrlDecoder().decode(text);
        if (!encode(b).equals(text)) {
            throw new IllegalArgumentException("Not a key");
        }
        return b;
    }

    static String encode(byte[] b) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    static ECPublicKey publicKey(byte[] point) {
        if (point.length != POINT_LENGTH || point[0] != 4) {
            throw new IllegalArgumentException("Not a point");
        }
        BigInteger x = new BigInteger(1, Arrays.copyOfRange(point, 1, 33));
        BigInteger y = new BigInteger(1, Arrays.copyOfRange(point, 33, 65));
        BigInteger p = ((ECFieldFp) CURVE.getCurve().getField()).getP();
        BigInteger right = x.pow(3).add(CURVE.getCurve().getA().multiply(x)).add(CURVE.getCurve().getB()).mod(p);
        if (x.compareTo(p) >= 0 || y.compareTo(p) >= 0 || !y.multiply(y).mod(p).equals(right)) {
            throw new IllegalArgumentException("Not on the curve");
        }
        try {
            return (ECPublicKey) KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(new ECPoint(x, y), CURVE));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    static ECPrivateKey privateKey(byte[] scalar) {
        BigInteger s = new BigInteger(1, scalar);
        if (scalar.length != 32 || s.signum() == 0 || s.compareTo(CURVE.getOrder()) >= 0) {
            throw new IllegalArgumentException("Not a private key");
        }
        try {
            return (ECPrivateKey) KeyFactory.getInstance("EC").generatePrivate(new ECPrivateKeySpec(s, CURVE));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    static byte[] bytes(ECPublicKey key) {
        byte[] r = new byte[POINT_LENGTH];
        r[0] = 4;
        copy(key.getW().getAffineX(), r, 1);
        copy(key.getW().getAffineY(), r, 33);
        return r;
    }

    private static void copy(BigInteger n, byte[] to, int at) {
        byte[] b = n.toByteArray();
        int length = Math.min(32, b.length);
        System.arraycopy(b, b.length - length, to, at + 32 - length, length);
    }

    static KeyPair generate() {
        try {
            KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
            g.initialize(new ECGenParameterSpec("secp256r1"));
            return g.generateKeyPair();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static ECParameterSpec curve() {
        try {
            AlgorithmParameters a = AlgorithmParameters.getInstance("EC");
            a.init(new ECGenParameterSpec("secp256r1"));
            return a.getParameterSpec(ECParameterSpec.class);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
