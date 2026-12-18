package app.mikraal.plataforma.cifrado;

import java.security.GeneralSecurityException;
import java.util.Base64;

/**
 * Clave maestra local, para desarrollo y tests. Se configura en base64 (32 bytes) y solo existe en el perfil
 * local: en otro entorno la aplicación no arranca sin un adaptador de KMS.
 */
public final class AlmacenDeClavesLocal implements AlmacenDeClaves {

    private final byte[] maestra;

    public AlmacenDeClavesLocal(String maestraBase64) {
        this.maestra = Base64.getDecoder().decode(maestraBase64);
        if (maestra.length != 32) {
            throw new IllegalArgumentException("La clave maestra local debe tener 32 bytes");
        }
    }

    @Override
    public byte[] envolver(byte[] claveDeDatos, String contexto) {
        return Aes.cifrar(maestra, claveDeDatos, "envoltura|" + contexto);
    }

    @Override
    public byte[] desenvolver(byte[] claveEnvuelta, String contexto) {
        try {
            return Aes.descifrar(maestra, claveEnvuelta, "envoltura|" + contexto);
        } catch (GeneralSecurityException e) {
            throw new DatoIlegible();
        }
    }
}
