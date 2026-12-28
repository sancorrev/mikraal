package app.mikraal.keycloak;

import java.util.List;
import org.keycloak.Config;
import org.keycloak.authentication.Authenticator;
import org.keycloak.authentication.AuthenticatorFactory;
import org.keycloak.models.AuthenticationExecutionModel.Requirement;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.KeycloakSessionFactory;
import org.keycloak.provider.ProviderConfigProperty;

/** {@code KC_SPI_AUTHENTICATOR__MIKRAAL_CONFIRM_EMAIL__PAUSE_SECONDS} changes how long until another email can be asked for. */
public class ConfirmEmailFactory implements AuthenticatorFactory {

    static final String ID = "mikraal-confirm-email";
    static final int PAUSE_SECONDS = 45;

    private int pauseSeconds;

    @Override
    public void init(Config.Scope config) {
        pauseSeconds = config.getInt("pauseSeconds", PAUSE_SECONDS);
    }

    @Override
    public Authenticator create(KeycloakSession session) {
        return new ConfirmEmail(pauseSeconds);
    }

    @Override
    public String getId() {
        return ID;
    }

    @Override
    public String getDisplayType() {
        return "mikraal: confirm the email";
    }

    @Override
    public String getHelpText() {
        return "Writes to the email of the sign-up form and shows the same page whether it had an account or not.";
    }

    @Override
    public String getReferenceCategory() {
        return null;
    }

    @Override
    public boolean isConfigurable() {
        return false;
    }

    @Override
    public Requirement[] getRequirementChoices() {
        return new Requirement[] {Requirement.REQUIRED, Requirement.DISABLED};
    }

    @Override
    public boolean isUserSetupAllowed() {
        return false;
    }

    @Override
    public List<ProviderConfigProperty> getConfigProperties() {
        return List.of();
    }

    @Override
    public void postInit(KeycloakSessionFactory factory) {
        // Nothing to prepare.
    }

    @Override
    public void close() {
        // Nothing open.
    }
}
