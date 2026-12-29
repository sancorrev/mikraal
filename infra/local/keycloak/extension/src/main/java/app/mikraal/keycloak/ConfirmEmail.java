package app.mikraal.keycloak;

import jakarta.ws.rs.core.MultivaluedMap;
import jakarta.ws.rs.core.Response;
import java.net.URI;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.jboss.logging.Logger;
import org.keycloak.authentication.AuthenticationFlowContext;
import org.keycloak.authentication.AuthenticationFlowError;
import org.keycloak.authentication.Authenticator;
import org.keycloak.authentication.actiontoken.verifyemail.VerifyEmailActionToken;
import org.keycloak.email.EmailException;
import org.keycloak.email.EmailTemplateProvider;
import org.keycloak.forms.login.LoginFormsProvider;
import org.keycloak.models.ClientModel;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.RealmModel;
import org.keycloak.models.UserModel;
import org.keycloak.services.util.ResolveRelative;
import org.keycloak.sessions.AuthenticationSessionCompoundId;
import org.keycloak.sessions.AuthenticationSessionModel;

/**
 * «We have written to you», after {@link SignUpForm}. The page is the same whether the account is new or not; the email is
 * not: a link to confirm it, or a notice that there was one already. The link is Keycloak's own and so is what it opens.
 */
class ConfirmEmail implements Authenticator {

    private static final Logger LOG = Logger.getLogger(ConfirmEmail.class);
    private static final String EMAIL = "mikraal.email";
    private static final String SENT_AT = "mikraal.email.sent-at";
    /** Until when the last link works. It outlives starting again, to be able to say why. */
    private static final String VALID_UNTIL = "mikraal.link.valid-until";

    private final int pauseSeconds;

    ConfirmEmail(int pauseSeconds) {
        this.pauseSeconds = pauseSeconds;
    }

    /** The email this browser is signing up with. */
    static void of(AuthenticationSessionModel browser, String email) {
        browser.setAuthNote(EMAIL, email);
    }

    /** Whether this browser asked for a link that no longer works. */
    static boolean hasExpired(AuthenticationSessionModel browser) {
        String until = browser.getClientNote(VALID_UNTIL);
        return until != null && now() > Integer.parseInt(until);
    }

    @Override
    public void authenticate(AuthenticationFlowContext context) {
        if (email(context) == null) {
            context.failure(AuthenticationFlowError.INTERNAL_ERROR);
            return;
        }
        // Reloading the page does not write again.
        if (context.getAuthenticationSession().getAuthNote(SENT_AT) == null) {
            write(context);
            SameTime.waitUntilItIsOver(context.getSession());
        }
        context.challenge(page(context, null));
    }

    @Override
    public void action(AuthenticationFlowContext context) {
        MultivaluedMap<String, String> form = context.getHttpRequest().getDecodedFormParameters();
        if (form.containsKey("change")) {
            context.resetFlow();
            return;
        }
        int left = secondsLeft(context);
        if (left == 0) {
            write(context);
        }
        context.challenge(page(context, left == 0 ? "confirmEmailSentAgain" : "confirmEmailWait"));
    }

    private Response page(AuthenticationFlowContext context, String message) {
        int left = secondsLeft(context);
        LoginFormsProvider form = context.form().setAttribute("email", email(context)).setAttribute("secondsLeft", left)
                .setAttribute("validMinutes", validMinutes(context.getRealm()));
        if (message != null) {
            form.setInfo(message, left);
        }
        return form.createForm("confirm-email.ftl");
    }

    private int secondsLeft(AuthenticationFlowContext context) {
        String at = context.getAuthenticationSession().getAuthNote(SENT_AT);
        return at == null ? 0 : Math.max(0, Integer.parseInt(at) + pauseSeconds - now());
    }

    private void write(AuthenticationFlowContext context) {
        KeycloakSession session = context.getSession();
        RealmModel realm = context.getRealm();
        AuthenticationSessionModel browser = context.getAuthenticationSession();
        browser.setAuthNote(SENT_AT, String.valueOf(now()));
        browser.setClientNote(VALID_UNTIL, String.valueOf(now() + validSeconds(realm)));
        UserModel user = session.users().getUserByEmail(realm, email(context));
        if (user == null || !user.isEnabled()) {
            return;
        }
        EmailTemplateProvider emails = session.getProvider(EmailTemplateProvider.class)
                .setAuthenticationSession(browser).setRealm(realm).setUser(user);
        try {
            if (user.isEmailVerified()) {
                emails.send("accountExistsSubject", "account-exists.ftl", new HashMap<>(Map.of("link", home(session, browser.getClient()))));
            } else {
                emails.sendVerifyEmail(link(context, user), validMinutes(realm));
            }
        } catch (EmailException e) {
            LOG.error("An email of the sign-up could not be written: " + e.getMessage());
        }
    }

    private static String link(AuthenticationFlowContext context, UserModel user) {
        AuthenticationSessionModel browser = context.getAuthenticationSession();
        int until = now() + validSeconds(context.getRealm());
        VerifyEmailActionToken token = new VerifyEmailActionToken(user.getId(), until,
                AuthenticationSessionCompoundId.fromAuthSession(browser).getEncodedId(), user.getEmail(), browser.getClient().getClientId());
        URI link = context.getActionTokenUrl(token.serialize(context.getSession(), context.getRealm(), context.getUriInfo()));
        return link.toString();
    }

    private static String home(KeycloakSession session, ClientModel web) {
        String url = ResolveRelative.resolveRelativeUri(session, web.getRootUrl(), web.getBaseUrl());
        return url == null ? "" : url;
    }

    private static int now() {
        return (int) Instant.now().getEpochSecond();
    }

    private static int validSeconds(RealmModel realm) {
        return realm.getActionTokenGeneratedByUserLifespan(VerifyEmailActionToken.TOKEN_TYPE);
    }

    private static long validMinutes(RealmModel realm) {
        return TimeUnit.SECONDS.toMinutes(validSeconds(realm));
    }

    private static String email(AuthenticationFlowContext context) {
        return context.getAuthenticationSession().getAuthNote(EMAIL);
    }

    @Override
    public boolean requiresUser() {
        return false;
    }

    @Override
    public boolean configuredFor(KeycloakSession session, RealmModel realm, UserModel user) {
        return true;
    }

    @Override
    public void setRequiredActions(KeycloakSession session, RealmModel realm, UserModel user) {
        // It has none of its own: Keycloak's «update password» was already asked for with the account.
    }

    @Override
    public void close() {
        // Nothing open.
    }
}
