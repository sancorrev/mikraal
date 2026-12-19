package app.mikraal.platform.db;

import com.zaxxer.hikari.HikariDataSource;
import javax.sql.DataSource;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Database access of a module: its schema, its application role (without BYPASSRLS), its pool and its
 * transaction manager. Each module only has privileges on its own schema: a join with another schema
 * fails in the database.
 */
public final class ModuleDb implements AutoCloseable {

    private final String name;
    private final HikariDataSource dataSource;
    private final TransactionManager manager;
    private final Transactions transactions;
    private final JdbcClient jdbc;

    ModuleDb(String name, HikariDataSource dataSource) {
        this.name = name;
        this.dataSource = dataSource;
        this.manager = new TransactionManager(name, dataSource);
        this.transactions = new Transactions(manager);
        this.jdbc = JdbcClient.create(dataSource);
    }

    public String name() {
        return name;
    }

    /** PostgreSQL schema name, which matches the module's. */
    public String schema() {
        return name;
    }

    public DataSource dataSource() {
        return dataSource;
    }

    public TransactionManager manager() {
        return manager;
    }

    public Transactions tx() {
        return transactions;
    }

    public JdbcClient jdbc() {
        return jdbc;
    }

    @Override
    public void close() {
        dataSource.close();
    }
}
