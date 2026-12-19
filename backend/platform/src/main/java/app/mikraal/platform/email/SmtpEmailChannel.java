package app.mikraal.platform.email;

import jakarta.mail.Message;
import jakarta.mail.MessagingException;
import jakarta.mail.Session;
import jakarta.mail.Transport;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;
import java.util.Properties;

/** {@link EmailChannel} over SMTP without authentication: only for the local test mailbox. */
public class SmtpEmailChannel implements EmailChannel {

    private final Session session;
    private final String sender;

    public SmtpEmailChannel(String host, int port, String sender) {
        Properties p = new Properties();
        p.put("mail.smtp.host", host);
        p.put("mail.smtp.port", String.valueOf(port));
        p.put("mail.smtp.connectiontimeout", "5000");
        p.put("mail.smtp.timeout", "5000");
        this.session = Session.getInstance(p);
        this.sender = sender;
    }

    @Override
    public void send(Email email) {
        try {
            MimeMessage m = new MimeMessage(session);
            m.setFrom(new InternetAddress(sender));
            m.setRecipient(Message.RecipientType.TO, new InternetAddress(email.forWhom()));
            m.setSubject(email.subject(), StandardCharsets.UTF_8.name());
            m.setText(email.text(), StandardCharsets.UTF_8.name());
            Transport.send(m);
        } catch (MessagingException e) {
            // Neither the recipient nor the content in the error message.
            throw new IllegalStateException("Could not send the email: " + e.getClass().getSimpleName());
        }
    }
}
