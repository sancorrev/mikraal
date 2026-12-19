package app.mikraal.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.mikraal.platform.db.TransactionManager;
import app.mikraal.platform.db.Transactions;
import app.mikraal.platform.context.Context;
import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.NoActiveGroup;
import app.mikraal.platform.id.Ids;
import app.mikraal.platform.outbox.Event;
import app.mikraal.platform.testing.TestDatabase;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.datasource.AbstractDataSource;

class GroupTransactionsTest {

    static PlatformEnvironment environment;
    static final UUID BREZO = Ids.newId();
    static final UUID DRAGO = Ids.newId();

    @BeforeAll
    static void prepare() {
        // Pool reduced to one connection: every transaction reuses the same one.
        environment = new PlatformEnvironment(TestDatabase.newDatabase(), 1);
        for (UUID g : List.of(BREZO, DRAGO)) {
            CurrentContext.with(Context.system(g), () -> environment.group.tx().inGroup(
                    () -> environment.groupsOutbox.publish(Event.of("groups.test-done.v1", Map.of("thingId", g.toString())))));
        }
    }

    @AfterAll
    static void close() {
        environment.close();
    }

    @Test
    void a_business_transaction_without_group_is_rejected_before_requesting_a_connection() {
        AtomicInteger requested = new AtomicInteger();
        var ds = new AbstractDataSource() {
            @Override
            public java.sql.Connection getConnection() {
                requested.incrementAndGet();
                throw new AssertionError("Should not request a connection");
            }

            @Override
            public java.sql.Connection getConnection(String u, String p) {
                return getConnection();
            }
        };
        Transactions tx = new Transactions(new TransactionManager("test", ds));
        assertThatThrownBy(() -> tx.inGroup(() -> 1)).isInstanceOf(NoActiveGroup.class);
        // Also with an account but without a group.
        assertThatThrownBy(() -> CurrentContext.with(Context.ofAccount(Ids.newId(), null), () -> tx.inGroup(() -> 1)))
                .isInstanceOf(NoActiveGroup.class);
        assertThat(requested).hasValue(0);
    }

    @Test
    void without_a_set_group_no_row_is_visible() {
        long rows = environment.group.tx().withoutGroup(() ->
                environment.group.jdbc().sql("select count(*) from outbox").query(Long.class).single());
        assertThat(rows).isZero();
        // Outside a transaction neither: the connection carries no group.
        long withoutTx = environment.group.jdbc().sql("select count(*) from outbox").query(Long.class).single();
        assertThat(withoutTx).isZero();
    }

    @Test
    void with_one_connection_two_consecutive_requests_from_different_groups_do_not_mix() {
        for (int i = 0; i < 5; i++) {
            for (UUID g : List.of(BREZO, DRAGO, BREZO)) {
                List<UUID> seen = CurrentContext.with(Context.system(g), () -> environment.group.tx().inGroup(() ->
                        environment.group.jdbc().sql("select tenant_id from outbox").query(UUID.class).list()));
                assertThat(seen).containsOnly(g).hasSize(1);
                String setting = CurrentContext.with(Context.system(g), () -> environment.group.tx().inGroup(() ->
                        environment.group.jdbc().sql("select current_setting('app.tenant_id', true)").query(String.class).single()));
                assertThat(setting).isEqualTo(g.toString());
            }
            // And a transaction without a group right after does not inherit the previous one.
            String after = environment.group.tx().withoutGroup(() ->
                    environment.group.jdbc().sql("select coalesce(current_setting('app.tenant_id', true), '')").query(String.class).single());
            assertThat(after).isEmpty();
        }
    }

    @Test
    void the_context_account_is_set_in_the_transaction() {
        UUID account = Ids.newId();
        String seen = CurrentContext.with(Context.ofAccount(account, BREZO), () -> environment.group.tx().inGroup(() ->
                environment.group.jdbc().sql("select current_setting('app.account_id', true)").query(String.class).single()));
        assertThat(seen).isEqualTo(account.toString());
    }

    @Test
    void inside_a_transaction_without_group_a_new_one_requires_a_group_again() {
        assertThatThrownBy(() -> environment.group.tx().withoutGroup(() -> environment.access.tx().inGroup(() -> 1)))
                .isInstanceOf(NoActiveGroup.class);
    }
}
