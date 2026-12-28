package app.mikraal.platform.email;

/**
 * Sending email from mikraal's own address. Locally, a test mailbox (Mailpit) over SMTP. The group's mailbox, with
 * Google or Microsoft, is {@link MailboxProvider}. An email never carries health data.
 */
public interface EmailChannel {

    record Email(String forWhom, String subject, String text) {
    }

    void send(Email email);
}
