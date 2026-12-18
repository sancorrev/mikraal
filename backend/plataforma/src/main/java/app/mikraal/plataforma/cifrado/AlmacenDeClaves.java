package app.mikraal.plataforma.cifrado;

/**
 * Clave maestra del cifrado por sobre. Envuelve y desenvuelve las claves de datos; la clave maestra nunca
 * sale de aquí. En producción, un KMS (pendiente); en desarrollo, {@link AlmacenDeClavesLocal}.
 */
public interface AlmacenDeClaves {

    /**
     * @param claveDeDatos clave de datos en claro
     * @param contexto     contexto que se autentica con la clave (grupo y ronda): una clave envuelta copiada a
     *                     otro grupo no se puede desenvolver
     */
    byte[] envolver(byte[] claveDeDatos, String contexto);

    byte[] desenvolver(byte[] claveEnvuelta, String contexto);
}
