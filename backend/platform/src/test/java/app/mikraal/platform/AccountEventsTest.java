package app.mikraal.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.db.ModuleDb;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.AccountEventConsumer;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.outbox.AccountEventReceived;
import app.mikraal.platform.outbox.EventWithoutGroup;
import app.mikraal.platform.outbox.Dispatcher;
import app.mikraal.platform.testing.TestDatabase;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Account events (package 02): about the account, unique on the platform, not about a group. They leave with the
 * same guarantees as group events (same transaction, exactly once) and only for types marked as account events.
 */
class AccountEventsTest {

    static PlatformEnvironment environment;
    static Dispatcher dispatcher;
    static final List<AccountEventReceived> RECEIVED = new CopyOnWriteArrayList<>();
    static final AccountEventConsumer CONSUMER = new AccountEventConsumer() {
        @Override
        public String name() {
            return "access.test-account";
        }

        @Override
        public Set<String> types() {
            return Set.of("groups.account-tested.v1");
        }

        @Override
        public ModuleDb module() {
            return environment.access;
        }

        @Override
        public void process(AccountEventReceived event) {
            RECEIVED.add(event);
        }
    };

    @BeforeAll
    static void prepare() {
        environment = new PlatformEnvironment(TestDatabase.newDatabase(), 3);
        dispatcher = new Dispatcher(List.of(environment.groupsOutbox), List.of(), List.of(CONSUMER), List::of,
                environment.errors, environment.json, environment.clock, 3);
    }

    @AfterAll
    static void close() {
        environment.close();
    }

    @BeforeEach
    void clean() {
        RECEIVED.clear();
    }

    static UUID publish(UUID account) {
        return CurrentContext.with(Context.ofAccount(account, null), () -> environment.group.tx().withoutGroup(() ->
                environment.groupsOutbox.publishFromAccount(Event.of("groups.account-tested.v1", Map.of("accountId", account.toString())), account)));
    }

    @Test
    void leaves_without_group_with_the_account_and_arrives_once() {
        UUID account = Ids.newId();
        UUID id = publish(account);
        dispatcher.dispatch();
        assertThat(RECEIVED).singleElement().satisfies(e -> {
            assertThat(e.id()).isEqualTo(id);
            assertThat(e.accountId()).isEqualTo(account);
        });
        String over = environment.group.tx().withoutGroup(() -> environment.group.jdbc()
                .sql("select envelope::text from account_outbox where id = ?").param(id).query(String.class).single());
        assertThat(over).contains("\"accountid\"").doesNotContain("tenantid");

        // Delivered again by force: the consumer does not act twice.
        environment.group.tx().withoutGroup(() -> environment.group.jdbc()
                .sql("update account_outbox set delivered_at = null where id = ?").param(id).update());
        dispatcher.dispatch();
        assertThat(RECEIVED).hasSize(1);
    }

    @Test
    void if_the_transaction_rolls_back_nothing_leaves() {
        UUID account = Ids.newId();
        assertThatThrownBy(() -> CurrentContext.with(Context.ofAccount(account, null), () -> environment.group.tx().withoutGroup(() -> {
            environment.groupsOutbox.publishFromAccount(Event.of("groups.account-tested.v1", Map.of("accountId", account.toString())), account);
            throw new IllegalStateException("rolled back");
        }))).isInstanceOf(IllegalStateException.class);
        dispatcher.dispatch();
        assertThat(RECEIVED).isEmpty();
    }

    @Test
    void a_group_event_cannot_be_published_as_an_account_event() {
        UUID account = Ids.newId();
        UUID event = Ids.newId();
        assertThatThrownBy(() -> CurrentContext.with(Context.ofAccount(account, null), () -> environment.group.tx().withoutGroup(() ->
                environment.groupsOutbox.publishFromAccount(new Event(event, "groups.test-done.v1", Map.of("thingId", account.toString())), account))))
                .isInstanceOf(EventWithoutGroup.class);
        long errors = environment.platform.tx().withoutGroup(() -> environment.platform.jdbc()
                .sql("select count(*) from event_errors where event_id = ?").param(event).query(Long.class).single());
        assertThat(errors).isEqualTo(1);
    }
}
