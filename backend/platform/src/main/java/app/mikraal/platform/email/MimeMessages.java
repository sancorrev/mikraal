package app.mikraal.platform.email;

import jakarta.mail.Message;
import jakarta.mail.MessagingException;
import jakarta.mail.Session;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Properties;

/** The same message whatever takes it out: SMTP, Gmail or Microsoft Graph. */
final class MimeMessages {

    private MimeMessages() {
    }

    static MimeMessage message(Session session, InternetAddress from, EmailChannel.Email email) throws MessagingException {
        MimeMessage m = new MimeMessage(session);
        m.setFrom(from);
        m.setRecipient(Message.RecipientType.TO, new InternetAddress(email.forWhom()));
        m.setSubject(email.subject(), StandardCharsets.UTF_8.name());
        m.setText(email.text(), StandardCharsets.UTF_8.name());
        return m;
    }

    static InternetAddress from(String address, String name) throws MessagingException, IOException {
        InternetAddress from = new InternetAddress(address, name, StandardCharsets.UTF_8.name());
        from.validate();
        return from;
    }

    static byte[] bytes(String from, String fromName, EmailChannel.Email email) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            message(Session.getInstance(new Properties()), from(from, fromName), email).writeTo(out);
            return out.toByteArray();
        } catch (MessagingException | IOException e) {
            // Neither the recipient nor the content in the error message.
            throw new IllegalStateException("Could not write the email: " + e.getClass().getSimpleName());
        }
    }
}
