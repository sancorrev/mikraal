package app.mikraal.activities.internal;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.access.api.FgaObject;
import app.mikraal.access.api.Permissions;
import app.mikraal.access.api.Tuple;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.email.MailboxProviders;
import app.mikraal.platform.errors.BusinessError;
import java.time.Clock;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** The rest, with the database and a server that answers like the providers, is in {@code EmailAccountTest}. */
class GroupMailboxTest {

    static final Permissions ALL = new Permissions() {
        @Override
        public boolean can(UUID accountId, String relation, FgaObject object) {
            return true;
        }

        @Override
        public Set<Check> allowed(UUID accountId, Collection<Check> checks) {
            return Set.copyOf(checks);
        }

        @Override
        public List<UUID> objectsWith(UUID accountId, String relation, String type) {
            return List.of();
        }

        @Override
        public void grant(Collection<Tuple> tuples) {
            throw new UnsupportedOperationException();
        }

        @Override
        public void withdraw(Collection<Tuple> tuples) {
            throw new UnsupportedOperationException();
        }

        @Override
        public void forgetAccount(UUID accountId) {
            throw new UnsupportedOperationException();
        }

        @Override
        public void forget(FgaObject object) {
            throw new UnsupportedOperationException();
        }
    };

    @Test
    void a_provider_this_installation_has_not_set_up_is_said_so() {
        GroupMailbox m = new GroupMailbox(null, new MailboxProviders(List.of()), null, ALL, null, null, Clock.systemUTC());
        assertThatThrownBy(() -> CurrentContext.with(Context.ofAccount(new UUID(0, 1), new UUID(0, 2)), () -> m.connect("google")))
                .isInstanceOfSatisfying(BusinessError.class, e -> org.assertj.core.api.Assertions.assertThat(e.code())
                        .isEqualTo("email-provider-not-available"));
    }
}
