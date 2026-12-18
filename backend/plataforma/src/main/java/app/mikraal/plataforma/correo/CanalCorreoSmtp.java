package app.mikraal.plataforma.correo;

import jakarta.mail.Message;
import jakarta.mail.MessagingException;
import jakarta.mail.Session;
import jakarta.mail.Transport;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;
import java.util.Properties;

/** {@link CanalCorreo} por SMTP sin autenticación: solo para el buzón de pruebas local. */
public class CanalCorreoSmtp implements CanalCorreo {

    private final Session sesion;
    private final String remitente;

    public CanalCorreoSmtp(String host, int puerto, String remitente) {
        Properties p = new Properties();
        p.put("mail.smtp.host", host);
        p.put("mail.smtp.port", String.valueOf(puerto));
        p.put("mail.smtp.connectiontimeout", "5000");
        p.put("mail.smtp.timeout", "5000");
        this.sesion = Session.getInstance(p);
        this.remitente = remitente;
    }

    @Override
    public void enviar(Correo correo) {
        try {
            MimeMessage m = new MimeMessage(sesion);
            m.setFrom(new InternetAddress(remitente));
            m.setRecipient(Message.RecipientType.TO, new InternetAddress(correo.para()));
            m.setSubject(correo.asunto(), StandardCharsets.UTF_8.name());
            m.setText(correo.texto(), StandardCharsets.UTF_8.name());
            Transport.send(m);
        } catch (MessagingException e) {
            // Sin el destinatario ni el contenido en el mensaje de error.
            throw new IllegalStateException("No se pudo enviar el correo: " + e.getClass().getSimpleName());
        }
    }
}
