package app.mikraal.platform.email;

/**
 * Sending email. Locally, a test mailbox (Mailpit) over SMTP. The group's email with Google or
 * Microsoft remains pending behind this same interface. An email never carries health data.
 */
public interface EmailChannel {

    record Email(String forWhom, String subject, String text) {
    }

    void send(Email email);
}
