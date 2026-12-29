package app.mikraal.keycloak;

import jakarta.ws.rs.core.MultivaluedMap;
import java.util.List;
import java.util.Set;
import org.keycloak.authentication.FormContext;
import org.keycloak.authentication.ValidationContext;
import org.keycloak.authentication.forms.RegistrationUserCreation;
import org.keycloak.events.Errors;
import org.keycloak.events.EventType;
import org.keycloak.forms.login.LoginFormsProvider;
import org.keycloak.models.RealmModel;
import org.keycloak.models.UserModel;
import org.keycloak.models.UserProvider;
import org.keycloak.protocol.oidc.OIDCLoginProtocol;
import org.keycloak.services.messages.Messages;
import org.keycloak.services.validation.Validation;
import org.keycloak.userprofile.UserProfile;
import org.keycloak.userprofile.ValidationException;

/**
 * The sign-up form, which only asks for the email. If it already has an account nothing says so: the flow goes on to
 * {@link ConfirmEmail} just the same, and only the owner of the mailbox finds out.
 */
public class SignUpForm extends RegistrationUserCreation {

    static final String ID = "mikraal-sign-up";
    private static final Set<String> TAKEN = Set.of(Messages.EMAIL_EXISTS, Messages.USERNAME_EXISTS);

    @Override
    public void buildPage(FormContext context, LoginFormsProvider form) {
        super.buildPage(context, form);
        if (ConfirmEmail.hasExpired(context.getAuthenticationSession())) {
            form.setAttribute("linkExpired", true);
        }
        // Coming back to correct it, the email is already written.
        form.setAttribute("emailWritten", context.getAuthenticationSession().getClientNote(OIDCLoginProtocol.LOGIN_HINT_PARAM));
    }

    @Override
    public void validate(ValidationContext context) {
        SameTime.start(context.getSession());
        MultivaluedMap<String, String> form = context.getHttpRequest().getDecodedFormParameters();
        try {
            getOrCreateUserProfile(context, form).validate();
        } catch (ValidationException e) {
            List<ValidationException.Error> toFix = e.getErrors().stream().filter(x -> !TAKEN.contains(x.getMessage())).toList();
            if (!toFix.isEmpty()) {
                context.error(Errors.INVALID_REGISTRATION);
                context.validationError(form, Validation.getFormErrorsFromValidation(toFix));
                return;
            }
        }
        context.success();
    }

    @Override
    public void success(FormContext context) {
        UserProfile profile = getOrCreateUserProfile(context, context.getHttpRequest().getDecodedFormParameters());
        String email = profile.getAttributes().getFirst(UserModel.EMAIL);
        RealmModel realm = context.getRealm();
        UserProvider users = context.getSession().users();
        UserModel user = users.getUserByEmail(realm, email);
        if (user == null && users.getUserByUsername(realm, email) == null) {
            user = profile.create();
            user.setEnabled(true);
            context.getEvent().user(user).success();
        }
        if (user != null && !user.isEmailVerified()) {
            // Chosen after opening the link. Whatever password an account never verified had was not its owner's.
            user.addRequiredAction(UserModel.RequiredAction.UPDATE_PASSWORD);
        }
        ConfirmEmail.of(context.getAuthenticationSession(), email);
        context.getAuthenticationSession().setClientNote(OIDCLoginProtocol.LOGIN_HINT_PARAM, email);
        context.newEvent().event(EventType.LOGIN).client(context.getAuthenticationSession().getClient());
    }

    @Override
    public String getDisplayType() {
        return "mikraal: sign-up form";
    }

    @Override
    public String getHelpText() {
        return "Asks for the email and creates the account, without saying whether there was one already.";
    }

    @Override
    public String getId() {
        return ID;
    }
}
