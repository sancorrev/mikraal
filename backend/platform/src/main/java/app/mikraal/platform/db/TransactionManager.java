package app.mikraal.platform.db;

import app.mikraal.platform.context.CurrentContext;
import app.mikraal.platform.context.NoActiveGroup;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.Optional;
import java.util.UUID;
import javax.sql.DataSource;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.TransactionDefinition;

/**
 * Transaction manager of a module. When each transaction opens it sets, with transaction scope
 * ({@code SET LOCAL}), the context's group and account:
 *
 * <pre>select set_config('app.tenant_id', ?, true), set_config('app.account_id', ?, true)</pre>
 *
 * <p>A business transaction without a group is rejected here, before requesting a connection. Only
 * transactions opened with {@link Transactions#withoutGroup} can start without a group, and in them RLS shows
 * no group row.
 */
public class TransactionManager extends JdbcTransactionManager {

    private static final String SET =
            "select set_config('app.tenant_id', ?, true), set_config('app.account_id', ?, true)";

    private final String module;
    private final ThreadLocal<Boolean> withoutGroup = ThreadLocal.withInitial(() -> false);

    public TransactionManager(String module, DataSource dataSource) {
        super(dataSource);
        this.module = module;
    }

    public String module() {
        return module;
    }

    boolean markWithoutGroup(boolean value) {
        boolean previous = withoutGroup.get();
        withoutGroup.set(value);
        return previous;
    }

    @Override
    protected void doBegin(Object transaction, TransactionDefinition definition) {
        if (!withoutGroup.get() && CurrentContext.tenantId().isEmpty()) {
            throw new NoActiveGroup();
        }
        super.doBegin(transaction, definition);
    }

    @Override
    protected void prepareTransactionalConnection(Connection connection, TransactionDefinition definition)
            throws SQLException {
        super.prepareTransactionalConnection(connection, definition);
        Optional<UUID> tenant = withoutGroup.get() ? Optional.empty() : CurrentContext.tenantId();
        Optional<UUID> account = CurrentContext.accountId();
        try (PreparedStatement ps = connection.prepareStatement(SET)) {
            ps.setString(1, tenant.map(UUID::toString).orElse(""));
            ps.setString(2, account.map(UUID::toString).orElse(""));
            ps.execute();
        }
    }
}
