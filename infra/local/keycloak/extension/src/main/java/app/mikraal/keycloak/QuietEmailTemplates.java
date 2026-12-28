package app.mikraal.keycloak;

import java.util.List;
import java.util.Map;
import org.jboss.logging.Logger;
import org.keycloak.email.EmailException;
import org.keycloak.email.EmailSenderProvider;
import org.keycloak.email.freemarker.FreeMarkerEmailTemplateProvider;
import org.keycloak.executors.ExecutorsProvider;
import org.keycloak.models.AbstractKeycloakTransaction;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.KeycloakSessionFactory;
import org.keycloak.models.utils.KeycloakModelUtils;

/**
 * Keycloak's emails, without letting the page tell whether there was one: over the limit nothing is sent and nothing is
 * said, and the mail server is talked to after answering, so the answer does not take longer.
 */
class QuietEmailTemplates extends FreeMarkerEmailTemplateProvider {

    private static final Logger LOG = Logger.getLogger(QuietEmailTemplates.class);

    private final EmailLimit limit;

    QuietEmailTemplates(KeycloakSession session, EmailLimit limit) {
        super(session);
        this.limit = limit;
    }

    @Override
    public void send(String subjectKey, List<Object> subjectAttributes, String template, Map<String, Object> attributes, String address)
            throws EmailException {
        String to = address == null ? user.getEmail() : address;
        if (limit.allows(session.singleUseObjects(), realm.getId(), template, to)) {
            super.send(subjectKey, subjectAttributes, template, attributes, to);
        }
    }

    @Override
    protected void send(String subject, String textBody, String htmlBody, String address) {
        KeycloakSessionFactory factory = session.getKeycloakSessionFactory();
        String realmId = realm.getId();
        Runnable send = () -> KeycloakModelUtils.runJobInTransaction(factory, s -> {
            s.getContext().setRealm(s.realms().getRealm(realmId));
            try {
                s.getProvider(EmailSenderProvider.class).send(s.getContext().getRealm().getSmtpConfig(), address, subject, textBody, htmlBody);
            } catch (EmailException e) {
                LOG.error("An email could not be sent: the mail server did not take it");
            }
        });
        var executor = session.getProvider(ExecutorsProvider.class).getExecutor("mikraal-emails");
        session.getTransactionManager().enlistAfterCompletion(new AbstractKeycloakTransaction() {
            @Override
            protected void commitImpl() {
                executor.execute(send);
            }

            @Override
            protected void rollbackImpl() {
                // Nothing was saved: there is nothing to write about.
            }
        });
    }
}
