package app.mikraal.plataforma.correo;

/**
 * Envío de correo. En local, un buzón de pruebas (Mailpit) por SMTP. El correo del grupo con Google o
 * Microsoft queda pendiente tras esta misma interfaz. Un correo nunca lleva datos de salud.
 */
public interface CanalCorreo {

    record Correo(String para, String asunto, String texto) {
    }

    void enviar(Correo correo);
}
