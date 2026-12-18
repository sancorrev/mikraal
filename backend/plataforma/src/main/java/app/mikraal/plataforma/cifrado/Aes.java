package app.mikraal.plataforma.cifrado;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** AES-256-GCM con IV aleatorio de 12 bytes delante del texto cifrado. */
final class Aes {

    private static final SecureRandom AZAR = new SecureRandom();
    private static final int IV = 12;
    private static final int ETIQUETA_BITS = 128;

    private Aes() {
    }

    static byte[] claveNueva() {
        byte[] k = new byte[32];
        AZAR.nextBytes(k);
        return k;
    }

    static byte[] cifrar(byte[] clave, byte[] claro, String aad) {
        try {
            byte[] iv = new byte[IV];
            AZAR.nextBytes(iv);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(clave, "AES"), new GCMParameterSpec(ETIQUETA_BITS, iv));
            c.updateAAD(aad.getBytes(StandardCharsets.UTF_8));
            byte[] ct = c.doFinal(claro);
            return ByteBuffer.allocate(IV + ct.length).put(iv).put(ct).array();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Fallo al cifrar", e);
        }
    }

    static byte[] descifrar(byte[] clave, byte[] cifrado, String aad) throws GeneralSecurityException {
        if (cifrado.length < IV + ETIQUETA_BITS / 8) {
            throw new GeneralSecurityException("Cifrado demasiado corto");
        }
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(clave, "AES"), new GCMParameterSpec(ETIQUETA_BITS, cifrado, 0, IV));
        c.updateAAD(aad.getBytes(StandardCharsets.UTF_8));
        return c.doFinal(cifrado, IV, cifrado.length - IV);
    }
}
