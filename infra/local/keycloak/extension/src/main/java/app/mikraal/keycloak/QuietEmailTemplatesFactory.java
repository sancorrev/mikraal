package app.mikraal.keycloak;

import org.keycloak.Config;
import org.keycloak.email.EmailTemplateProvider;
import org.keycloak.email.freemarker.FreeMarkerEmailTemplateProviderFactory;
import org.keycloak.models.KeycloakSession;

/** Takes the place of Keycloak's own. {@code KC_SPI_EMAIL_TEMPLATE__MIKRAAL__PAUSE_SECONDS} and {@code __PER_HOUR} change the limit. */
public class QuietEmailTemplatesFactory extends FreeMarkerEmailTemplateProviderFactory {

    /** Under the page's countdown, so that a button pressed on time always sends. */
    static final int PAUSE_SECONDS = ConfirmEmailFactory.PAUSE_SECONDS - 5;
    static final int PER_HOUR = 5;

    private EmailLimit limit;

    @Override
    public void init(Config.Scope config) {
        limit = new EmailLimit(config.getInt("pauseSeconds", PAUSE_SECONDS), config.getInt("perHour", PER_HOUR));
    }

    @Override
    public EmailTemplateProvider create(KeycloakSession session) {
        return new QuietEmailTemplates(session, limit);
    }

    @Override
    public String getId() {
        return "mikraal";
    }

    @Override
    public int order() {
        return 1;
    }
}
