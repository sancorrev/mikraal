package app.mikraal.platform.email;

import jakarta.mail.MessagingException;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/**
 * Package 11. Stands in for Google and Microsoft in the local environment, with no credentials: what it sends goes to
 * the test mailbox from {@link #ADDRESS}. The code decides what happens: {@code local-ok} connects,
 * {@code local-revoked} connects a mailbox that is refused at the first email, {@code local-no-permission} and any other
 * are rejected, and {@code local-down} is a provider that does not answer.
 */
public class LocalMailbox implements MailboxProvider {

    public static final String ADDRESS = "grupo.de.prueba@example.com";

    private final SmtpEmailChannel smtp;
    private final URI redirectUri;

    public LocalMailbox(SmtpEmailChannel smtp, URI redirectUri) {
        this.smtp = smtp;
        this.redirectUri = redirectUri;
    }

    @Override
    public String name() {
        return "local";
    }

    @Override
    public URI authorizationUrl(String state, String challenge) {
        return URI.create(redirectUri + "?code=local-ok&state=" + URLEncoder.encode(state, StandardCharsets.UTF_8));
    }

    @Override
    public Connection connect(String code, String verifier) {
        return switch (code) {
            case "local-ok", "local-revoked" -> new Connection(ADDRESS, code);
            case "local-no-permission" -> throw new Rejected("permission");
            case "local-down" -> throw new Unavailable("local");
            default -> throw new Rejected("code");
        };
    }

    @Override
    public Access access(String credential) {
        if ("local-revoked".equals(credential)) {
            throw new Disconnected();
        }
        return new Access("local", null);
    }

    @Override
    public void forget(String credential) {
        // Nothing is kept.
    }

    @Override
    public void send(String accessToken, String from, String fromName, EmailChannel.Email email) {
        try {
            smtp.send(MimeMessages.from(from, fromName), email);
        } catch (MessagingException | IOException e) {
            throw new Unavailable(e.getClass().getSimpleName());
        }
    }

    @Override
    public void revoke(String credential) {
        // Nothing to revoke.
    }
}
